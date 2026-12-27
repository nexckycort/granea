import {ClipOp,FilterMode,ImageFormat,MipmapMode,PaintStyle,Skia,type SkCanvas,type SkTypeface} from '@shopify/react-native-skia';
import {decodeFile} from '../render/decode-file';
import {File,Paths} from 'expo-file-system';
import {uid,type Photo} from '../editor/model';
import {assetFile} from '../lib/asset-file';
import {renderFile} from '../render/engine';
import {faces} from './font';
import {layout,captionBox,stickerBox,type Caption,type Project} from './layout';

async function loadFace(name:Caption['font']){
 const file=await assetFile(faces[name]);
 const data=Skia.Data.fromBytes(await new File(file.uri).bytes());
 try{
  const face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
  if(!face)throw new Error('No se pudo cargar la fuente del texto.');
  return face;
 }finally{data.dispose();}
}

function caption(canvas:SkCanvas,layer:Caption,width:number,height:number,face:SkTypeface){
 const font=Skia.Font(face,Math.min(width,height)*layer.size/100);
 const paint=Skia.Paint();
 canvas.save();
 try{
  const {x,y,scale,size,contrast}=captionBox(layer,width,height,font.measureText(layer.text).width);
  canvas.rotate(layer.rotation,width*layer.x/100,height*layer.y/100);
  canvas.translate(x,y);
  canvas.scale(scale,scale);
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(contrast));
  if(layer.effect==='Sombra')canvas.drawText(layer.text,size*.055,size*.055,paint,font);
  if(layer.effect==='Contorno'){
   paint.setStyle(PaintStyle.Stroke);
   paint.setStrokeWidth(size*.08);
   canvas.drawText(layer.text,0,0,paint,font);
   paint.setStyle(PaintStyle.Fill);
  }
  paint.setColor(Skia.Color(layer.ink));
  canvas.drawText(layer.text,0,0,paint,font);
 }finally{canvas.restore();paint.dispose();font.dispose();}
}

type Box={x:number;y:number;width:number;height:number};
async function draw(canvas:SkCanvas,photo:Photo,box:Box,round=false,angle=0){
 const edge=Math.ceil(Math.max(box.width,box.height));
 const file=new File(await renderFile(photo,photo.edit,{format:'PNG',size:'Original',quality:100,info:false,haptics:false,signature:false},undefined,round?2048:edge));
 try{
  const image=await decodeFile(file,'No se pudo crear el collage.');
  try{
   canvas.save();
   try{
    const {x,y,width,height}=box;
    canvas.rotate(angle,x+width/2,y+height/2);
    const w=image.width(),h=image.height();
    const source=round?Skia.XYWHRect((w-Math.min(w,h))/2,(h-Math.min(w,h))/2,Math.min(w,h),Math.min(w,h)):Skia.XYWHRect(0,0,w,h);
    if(round)canvas.clipRRect(Skia.RRectXY(box,width/2,height/2),ClipOp.Intersect,true);
    canvas.drawImageRectOptions(image,source,box,FilterMode.Linear,MipmapMode.None);
   }finally{canvas.restore();}
  }finally{image.dispose();}
 }finally{file.delete();}
}

export async function flatten(project:Project,save:(uri:string)=>Promise<void>){
 const {width,height,images}=layout(project,2048,2048);
 const surface=Skia.Surface.Make(Math.max(1,Math.round(width)),Math.max(1,Math.round(height)));
 if(!surface)throw new Error('No se pudo crear el collage.');
 const output=new File(Paths.cache,'creative-'+uid()+'.png');
 try{
  const canvas=surface.getCanvas();
  canvas.clear(Skia.Color(project.paper));
  for(const {photo,box} of images)await draw(canvas,photo,box);
  let current:{name:Caption['font'];face:SkTypeface}|undefined;
  try{
   for(const layer of project.layers){
    if(layer.kind==='sticker'){
     await draw(canvas,layer.photo,stickerBox(layer,width,height),layer.round,layer.rotation);
     continue;
    }
    if(current?.name!==layer.font){
     current?.face.dispose();
     current=undefined;
     current={name:layer.font,face:await loadFace(layer.font)};
    }
    caption(canvas,layer,width,height,current.face);
   }
  }finally{current?.face.dispose();}
  surface.flush();
  const snapshot=surface.makeImageSnapshot();
  try{
   output.create();
   await output.write(snapshot.encodeToBytes(ImageFormat.PNG));
  }finally{snapshot.dispose();}
 }catch(error){
  if(output.exists)output.delete();
  throw error;
 }finally{surface.dispose();}
 try{await save(output.uri);}finally{if(output.exists)output.delete();}
}
