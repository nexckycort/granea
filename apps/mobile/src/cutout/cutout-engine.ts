import {AlphaType,ColorType,FilterMode,ImageFormat,MipmapMode,PaintStyle,Skia,StrokeCap,TileMode,processUniforms,type SkCanvas,type SkImage,type SkSurface} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import {checkExportSignal,copyTile,exportTiles,photoExportPlan,tileEdge} from '../export/export-plan';
import {defaults,freshEdit,uid,type Edit,type Photo,type Settings} from '../editor/model';
import {renderFile} from '../render/engine';
import {coverCrop,fitEdge,type Base,type Point,type Stroke} from './cutout-model';
import {cutoutShaderSource,cutoutUniforms,type Look,type Size} from './cutout-shader';
import {maskFinder,type MaskFinder} from './detect-masks';
import type {Raster} from './mask-math';
import {maskEdge,segmentation,type Segmentation} from './segment';

const previewEdge=1280;
const brushEdge=1024;
/** `close` deletes the file prepared for the detectors. */
export type Workspace={photo:SkImage;guide:SkImage;raster:Raster;find:MaskFinder;close:()=>void};
export type Backdrop={kind:'none'}|{kind:'color';color:string}|{kind:'photo';photo:Photo};

let runtime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
export function cutoutEffect(){
 runtime??=Skia.RuntimeEffect.Make(cutoutShaderSource);
 if(!runtime)throw new Error('No se pudo iniciar el recorte.');
 return runtime;
}

const rgba=(size:Size,alphaType=AlphaType.Premul)=>({...size,colorType:ColorType.RGBA_8888,alphaType});
const sizeOf=(image:SkImage):Size=>({width:image.width(),height:image.height()});
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

function imageFrom(pixels:Uint8Array,size:Size){
 const data=Skia.Data.fromBytes(pixels);
 try{
  const image=Skia.Image.MakeImage(rgba(size,AlphaType.Opaque),data,size.width*4);
  if(!image)throw new Error('No se pudo preparar el recorte.');
  return image;
 }finally{data.dispose();}
}

/** Renders the photo with its saved edits to a cache file, which the caller deletes. */
const editedFile=async(photo:Photo,size:Settings['size'],signal?:AbortSignal,edge?:number)=>
 new File(await renderFile(photo,photo.edit,{...defaults,format:'JPEG',quality:98,size,signature:false},signal,edge));
async function decode(file:File){
 const data=Skia.Data.fromBytes(await file.bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(data);
  if(!image)throw new Error('No se pudo preparar el recorte.');
  return image;
 }finally{data.dispose();}
}
async function decodeEdited(photo:Photo,size:Settings['size'],signal?:AbortSignal,edge?:number){
 const file=await editedFile(photo,size,signal,edge);
 try{return await decode(file);}finally{file.delete();}
}
export const loadPreview=(photo:Photo,signal?:AbortSignal)=>decodeEdited(photo,'Original',signal,previewEdge);

export async function openWorkspace(photo:Photo,signal?:AbortSignal):Promise<Workspace>{
 // A shader the graphics driver rejects must fail here, where the error is shown, and not while drawing.
 cutoutEffect();
 const image=await loadPreview(photo,signal);
 checkExportSignal(signal);
 const {guide,raster}=reduce(image);
 let file:Promise<File>|undefined;
 const source=async()=>(await (file??=editedFile({...photo,edit:framing(photo.edit)},'Original',signal,previewEdge))).uri;
 const close=()=>{file?.then(item=>{if(item.exists)item.delete();}).catch(()=>{});};
 return {photo:image,guide,raster,find:maskFinder(source,{width:raster.width,height:raster.height}),close};
}

/** Strong looks hide people and skies from the models, so they see the photo framed as edited but in its own colours. */
function framing({crop,rotation,flip,straighten,perspective,composition}:Edit):Edit{
 return {...freshEdit(),crop,rotation,flip,straighten,perspective,composition};
}

/** The small copy that is analysed, as pixels and as the image the shader compares colours with. */
function reduce(image:SkImage){
 const size=fitEdge(image.width(),image.height(),maskEdge);
 const surface=Skia.Surface.Make(size.width,size.height);
 if(!surface)throw new Error('No se pudo preparar el recorte.');
 try{
  const canvas=surface.getCanvas();
  canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(0,0,size.width,size.height),FilterMode.Linear,MipmapMode.Linear);
  surface.flush();
  const pixels=canvas.readPixels(0,0,rgba(size));
  if(!(pixels instanceof Uint8Array))throw new Error('No se pudo preparar el recorte.');
  return {guide:imageFrom(pixels,size),raster:{...size,pixels}};
 }finally{surface.dispose();}
}

/** Runs the segmentation in short slices. Resolves to undefined when a newer request replaced it. */
export async function runSegmentation({raster,find}:Workspace,base:Base,points:readonly Point[],face:Photo['face'],signal:AbortSignal):Promise<Segmentation|undefined>{
 const steps=segmentation(raster,base,points,face,await find(base));
 for(;;){
  await pause();
  if(signal.aborted)return;
  const step=steps.next();
  if(step.done)return step.value;
 }
}

export function maskImage(mask:Uint8Array,{width,height}:Size){
 const pixels=new Uint8Array(mask.length*4);
 for(let i=0,p=0;i<mask.length;i++,p+=4){
  pixels[p]=pixels[p+1]=pixels[p+2]=mask[i];
  pixels[p+3]=255;
 }
 return imageFrom(pixels,{width,height});
}

// A canvas keeps its surface alive until garbage collection, so strokes reuse one surface per size.
let brushSurface:{surface:SkSurface;canvas:SkCanvas;size:Size}|undefined;
function brushWorkspace(size:Size){
 if(brushSurface?.size.width===size.width&&brushSurface.size.height===size.height)return brushSurface;
 const surface=Skia.Surface.Make(size.width,size.height);
 if(!surface)throw new Error('No se pudo preparar el recorte.');
 brushSurface={surface,canvas:surface.getCanvas(),size};
 return brushSurface;
}

/** White adds to the base mask, black removes from it and transparent leaves the automatic mask. */
export function brushImage(strokes:readonly Stroke[],photo:Size){
 const size=fitEdge(photo.width,photo.height,strokes.length?brushEdge:8);
 const {surface,canvas}=brushWorkspace(size);
 const edge=Math.max(size.width,size.height);
 const paint=Skia.Paint();
 try{
  canvas.clear(Skia.Color('transparent'));
  paint.setAntiAlias(true);
  paint.setStrokeCap(StrokeCap.Round);
  for(const {path,size:diameter,include} of strokes){
   paint.setColor(Skia.Color(include?'white':'black'));
   paint.setStrokeWidth(diameter*edge);
   paint.setStyle(PaintStyle.Fill);
   canvas.drawCircle(path[0]*size.width,path[1]*size.height,diameter*edge/2,paint);
   paint.setStyle(PaintStyle.Stroke);
   for(let i=2;i<path.length;i+=2)canvas.drawLine(path[i-2]*size.width,path[i-1]*size.height,path[i]*size.width,path[i+1]*size.height,paint);
  }
  surface.flush();
  return surface.makeImageSnapshot();
 }finally{paint.dispose();}
}

// Same reason as the brush: one tile surface serves every export.
let tileSurface:{surface:SkSurface;canvas:SkCanvas}|undefined;
function tileWorkspace(){
 if(tileSurface)return tileSurface;
 const surface=Skia.Surface.MakeOffscreen(tileEdge,tileEdge)??Skia.Surface.Make(tileEdge,tileEdge);
 if(!surface)throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
 tileSurface={surface,canvas:surface.getCanvas()};
 return tileSurface;
}

export async function allowGallery(){
 const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
 if(!permission.granted)throw new Error('Permite que Granea guarde fotos en los ajustes del dispositivo.');
}
/** Hands the PNG to the photo library untouched, which is the only way its transparency leaves Granea. */
export async function moveToGallery(uri:string){
 try{await MediaLibrary.Asset.create(uri);}finally{new File(uri).delete();}
}

export type CutoutExport={
 photo:Photo;look:Look;mask:SkImage;guide:SkImage;brush:SkImage;backdrop:Backdrop;size:Settings['size'];signal?:AbortSignal;
};

/** Composes the cutout from the original photo and writes a PNG to the cache. */
export async function exportCutout({photo,look,mask,guide,brush,backdrop,size,signal}:CutoutExport){
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(resource:T):T{resources.push(resource);return resource;}
 const release=()=>{for(const resource of resources.splice(0).reverse())resource.dispose();};
 try{
  const image=own(await decodeEdited(photo,size,signal));
  const output=sizeOf(image),{width,height}=output;
  let behind:{image:SkImage;crop:ReturnType<typeof coverCrop>}|undefined;
  if(backdrop.kind==='photo'){
   const other=backdrop.photo;
   const plan=photoExportPlan(other.width,other.height,other.edit,'1080 px');
   const cover=Math.ceil(Math.max(plan.width,plan.height)*Math.max(width/plan.width,height/plan.height));
   // A panorama behind a tall photo would otherwise be decoded far beyond what fits in memory.
   const edge=Math.min(cover,Math.floor(Math.max(plan.width,plan.height)*Math.sqrt(24e6/(plan.width*plan.height))));
   const decoded=own(await decodeEdited(other,'Original',signal,edge));
   behind={image:decoded,crop:coverCrop(decoded.width(),decoded.height(),width,height)};
  }
  checkExportSignal(signal);
  const effect=cutoutEffect();
  const clamped=(item:SkImage,filter:FilterMode)=>own(item.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None));
  const uniforms=processUniforms(effect,cutoutUniforms({...look,overlay:false},output,sizeOf(mask),sizeOf(brush)));
  const paint=own(Skia.Paint());
  paint.setShader(own(effect.makeShaderWithChildren(uniforms,[
   clamped(image,FilterMode.Nearest),clamped(mask,FilterMode.Nearest),clamped(guide,FilterMode.Nearest),clamped(brush,FilterMode.Linear),
  ])));
  const {surface,canvas}=tileWorkspace();
  const assembled=new Uint8Array(width*height*4);
  // The shader works in full-image coordinates, so tiles join without seams.
  for(const tile of exportTiles(width,height)){
   await pause();
   checkExportSignal(signal);
   canvas.save();
   canvas.clear(Skia.Color(backdrop.kind==='color'?backdrop.color:'transparent'));
   canvas.translate(-tile.x,-tile.y);
   if(behind){
    const {x,y,width:w,height:h}=behind.crop;
    canvas.drawImageRectOptions(behind.image,Skia.XYWHRect(x,y,w,h),Skia.XYWHRect(0,0,width,height),FilterMode.Linear,MipmapMode.None);
   }
   canvas.drawRect(Skia.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
   canvas.restore();
   surface.flush();
   const snapshot=surface.makeImageSnapshot();
   try{
    const pixels=snapshot.readPixels(0,0,rgba({width:tile.width,height:tile.height}));
    if(!(pixels instanceof Uint8Array))throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
    copyTile(assembled,width,tile,pixels);
   }finally{snapshot.dispose();}
  }
  checkExportSignal(signal);
  // Release the decoded photos before the full image is copied into native memory.
  release();
  const data=own(Skia.Data.fromBytes(assembled));
  const result=Skia.Image.MakeImage(rgba(output),data,width*4);
  if(!result)throw new Error('Memoria insuficiente. Usa una resolución menor.');
  const encoded=own(result).encodeToBytes(ImageFormat.PNG,100);
  if(!encoded?.length)throw new Error('No se pudo codificar la foto.');
  release();
  // The prefix lets `clearStaleCache` remove the file later.
  const file=new File(Paths.cache,'granea-'+uid()+'.png');
  file.create({overwrite:true});
  await file.write(encoded);
  return file.uri;
 }finally{release();}
}
