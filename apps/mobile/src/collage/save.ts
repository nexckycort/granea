import {captionFace} from './caption-font';
import {renderFile,withRenderedImage} from '../render/engine';
import {cropSize,defaults,uid,type Photo} from '../editor/model';
import {withSource} from './photo-source';
import {backdrop,dimensions,onPage,windowBox,type Board} from './composition';
import {defaultScale,openSurface,photoEdge,type Scale} from './resolution';
import {drawPrint} from './print';
import {BlurStyle,ClipOp,FilterMode,ImageFormat,MipmapMode,Skia,type SkCanvas,type SkImage,type SkSurface} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import {fromPreview} from '../lens/depth';
import {addToGallery} from '../lib/gallery';
import {requireGallery} from '../lib/permissions';
import {C} from '../theme/theme';
import {aperture,crop,filename,pageCount,pageHeight,visibleSlots,type Box,type Picture,type Project,type Slot} from './layout';

export async function jpeg(uri:string,edge:number,width=0,height=0){
 const context=ImageManipulator.manipulate(uri);
 try{
  if(Math.max(width,height)>edge)context.resize(width>height?{width:edge}:{height:edge});
  const image=await context.renderAsync();
  try{return await image.saveAsync({format:SaveFormat.JPEG,compress:.98});}
  finally{image.release();}
 }finally{context.release();}
}

const output={...defaults,format:'PNG' as const,signature:false};
export async function preparePicture(photo:Photo,track:(uri:string)=>void,previous?:Picture){
 const preview=await renderFile(fromPreview(photo),photo.edit,output,undefined,960);
 track(preview);
 return withSource(photo,preview,previous);
}

export async function pickPictures(limit:number,track:(uri:string)=>void){
 const result=await ImagePicker.launchImageLibraryAsync({
  mediaTypes:['images'],allowsMultipleSelection:limit!==1,orderedSelection:true,selectionLimit:limit,quality:1,
 });
 const photos:Picture[]=[];
 // A layout moves its photo into the project. Anything still here goes when the screen closes.
 for(const {uri} of result.assets??[])track(uri);
 for(const asset of result.assets??[]){
  const preview=await jpeg(asset.uri,960,asset.width,asset.height);
  track(preview.uri);
  photos.push({uri:asset.uri,sourceWidth:asset.width,sourceHeight:asset.height,preview:preview.uri,zoom:1,horizontal:0,vertical:0});
 }
 return photos;
}

function draw(canvas:SkCanvas,slot:Slot,photo:Picture,image:SkImage){
 const {x,y,width,height,angle,inset}=slot;
 canvas.save();
 const paint=Skia.Paint();
 try{
  canvas.translate(x,y);
  canvas.rotate(angle,width/2,height/2);
  if(inset){
   const shadow=Skia.MaskFilter.MakeBlur(BlurStyle.Normal,inset*.55,true);
   try{
    paint.setColor(Skia.Color('#00000030'));
    paint.setMaskFilter(shadow);
    canvas.drawRect(Skia.XYWHRect(0,inset*.35,width,height),paint);
    paint.setMaskFilter(null);
   }finally{shadow.dispose();}
   paint.setAntiAlias(true);
   paint.setColor(Skia.Color('white'));
   canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
  }
  const box=aperture(slot);
  canvas.clipRect(box,ClipOp.Intersect,true);
  const w=image.width(),h=image.height();
  canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,w,h),crop(box,w,h,photo),FilterMode.Linear,MipmapMode.None);
 }finally{paint.dispose();canvas.restore();}
}

type Draw=(image:SkImage)=>void;
type Load=(photo:Picture,box:Box,draw:Draw)=>Promise<void>;

async function withFile(file:File,use:Draw){
 const data=Skia.Data.fromBytes(await file.bytes());
 try{
  const image=Skia.Image.MakeImageFromEncoded(data);
  if(!image)throw new Error('No se pudo crear el collage.');
  try{use(image);}finally{image.dispose();}
 }finally{data.dispose();}
}
/** Renders the photo from its original with the pixels that its opening needs at this scale. */
const originals=(scale:Scale):Load=>async(photo,box,use)=>{
 const {source,sourceWidth=1,sourceHeight=1}=photo;
 if(source){
  const {w,h}=cropSize(source.width,source.height,source.edit);
  await withRenderedImage(source,photoEdge(box,w,h,photo.zoom,scale),use);
  return;
 }
 const file=new File((await jpeg(photo.uri,photoEdge(box,sourceWidth,sourceHeight,photo.zoom,scale),sourceWidth,sourceHeight)).uri);
 try{await withFile(file,use);}finally{file.delete();}
};
const previews:Load=(photo,_box,use)=>withFile(new File(photo.preview),use);

const pageSize=(project:Project|Board)=>'ratio' in project?dimensions[project.ratio]:[1080,pageHeight(project.format)] as const;

/** Draws in page units under one transform, so borders, shadows, gaps and cuts grow together with the photos. */
async function renderPage(surface:SkSurface,project:Project|Board,page:number,scale:number,load:Load){
 const [width]=pageSize(project);
 const face="items" in project&&project.items.some(p=>p.text&&!p.serif)?await captionFace():undefined;
 const serif='items' in project&&project.items.some(p=>p.serif||p.month!==undefined)?await captionFace(true):undefined;
 const canvas=surface.getCanvas();
 canvas.save();
 try{
  canvas.scale(scale,scale);
  const bg='items' in project?backdrop(project,page):undefined;
  canvas.clear(Skia.Color(bg?.value?.color??C.paper));
  const prints='items' in project?project.items.filter(item=>onPage(item,project.ratio,page)).map(item=>({...item,x:item.x-page*width})):visibleSlots(project,page).map(slot=>({...slot,photo:project.photos[slot.index]}));
  for(const slot of bg?.print.photo?[bg.print,...prints]:prints){
   const radius=Math.hypot(slot.width,slot.height)/2;
   if(slot.x+slot.width/2+radius<0||slot.x+slot.width/2-radius>width)continue;
   const photo=slot.photo;
   if(!photo){
    if('frame' in slot&&(slot.month!==undefined||slot.text)){
     canvas.save();canvas.translate(slot.x,slot.y);canvas.rotate(slot.angle,slot.width/2,slot.height/2);
     drawPrint(canvas,slot,null,slot.serif||slot.month!==undefined?serif:face);canvas.restore();
    }
    continue;
   }
   // One decoded photo at a time. Several originals together would not fit on a small phone.
   // oxlint-disable-next-line no-await-in-loop
   await load(photo,'frame' in slot?windowBox(slot):aperture(slot),image=>{
    if('frame' in slot){
     canvas.save();
     canvas.translate(slot.x,slot.y);
     canvas.rotate(slot.angle,slot.width/2,slot.height/2);
     drawPrint(canvas,slot,image,serif);
     canvas.restore();
    }else draw(canvas,slot,photo,image);
    surface.flush();
   });
  }
 }finally{canvas.restore();}
 const snapshot=surface.makeImageSnapshot();
 try{
  const bytes=snapshot.encodeToBytes(ImageFormat.JPEG,95);
  if(!bytes?.length)throw new Error('No se pudo codificar la foto.');
  return bytes;
 }finally{snapshot.dispose();}
}

export type CollageExport={
 scale?:Scale;
 /** Pages that an earlier attempt already saved, and the scale it used, which the rest must match. */
 resume?:{saved:number;scale:Scale};
 onPage:(saved:number,scale:Scale)=>void;
};
/** Resolves to the scale of the saved pages, which is smaller than the requested one when memory ran out. */
export async function saveCollage(project:Project|Board,{scale=defaultScale,resume,onPage:saved}:CollageExport){
 await requireGallery();
 const id=Date.now().toString(),total="items" in project?project.pages:pageCount(project);
 const [width,height]=pageSize(project);
 const target=openSurface((w,h)=>Skia.Surface.Make(w,h),width,height,resume?.scale??scale,!!resume);
 try{
  for(let page=resume?.saved??0;page<total;page++){
   const file=new File(Paths.cache,filename(id,page,total));
   try{
    // Pages share one surface and must be saved in order.
    // oxlint-disable-next-line no-await-in-loop
    const bytes=await renderPage(target.surface,project,page,target.scale,originals(target.scale));
    file.create();
    // oxlint-disable-next-line no-await-in-loop
    await file.write(bytes);
    // oxlint-disable-next-line no-await-in-loop
    await addToGallery(file.uri);
    saved(page+1,target.scale);
   }finally{try{if(file.exists)file.delete();}catch{}}
  }
 }finally{target.surface.dispose();}
 return target.scale;
}

/** Longest side of a cover, enough for a card on a dense screen. */
const coverEdge=480;
/** Draws the first page from the previews into a small cache file. */
export async function renderCover(board:Board){
 const [width,height]=dimensions[board.ratio],scale=coverEdge/Math.max(width,height);
 const surface=Skia.Surface.Make(Math.round(width*scale),Math.round(height*scale));
 if(!surface)throw new Error('No se pudo crear el collage.');
 try{
  const bytes=await renderPage(surface,board,0,scale,previews);
  const file=new File(Paths.cache,'granea-cover-'+uid()+'.jpg');
  file.create();
  await file.write(bytes);
  return file.uri;
 }finally{surface.dispose();}
}
