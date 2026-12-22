import {BlurStyle,ClipOp,FilterMode,ImageFormat,MipmapMode,Skia,type SkCanvas,type SkImage} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import {C} from '../theme/theme';
import {aperture,crop,filename,pageCount,pageHeight,visibleSlots,type Picture,type Project,type Slot} from './layout';

export async function jpeg(uri:string,edge:number,width=0,height=0){
 const context=ImageManipulator.manipulate(uri);
 try{
  if(Math.max(width,height)>edge)context.resize(width>height?{width:edge}:{height:edge});
  const image=await context.renderAsync();
  try{return await image.saveAsync({format:SaveFormat.JPEG,compress:.98});}
  finally{image.release();}
 }finally{context.release();}
}

export async function pickPictures(limit:number,track:(uri:string)=>void){
 const result=await ImagePicker.launchImageLibraryAsync({
  mediaTypes:['images'],allowsMultipleSelection:limit!==1,orderedSelection:true,selectionLimit:limit,quality:1,
 });
 const photos:Picture[]=[];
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

async function renderPage(project:Project,page:number){
 const height=pageHeight(project.format);
 const surface=Skia.Surface.Make(1080,height);
 if(!surface)throw new Error('No se pudo crear el collage.');
 try{
  const canvas=surface.getCanvas();
  canvas.clear(Skia.Color(C.paper));
  for(const slot of visibleSlots(project,page)){
   const photo=project.photos[slot.index];
   if(!photo)continue;
   const file=new File((await jpeg(photo.uri,Math.ceil(1920*photo.zoom),photo.sourceWidth,photo.sourceHeight)).uri);
   try{
    const data=Skia.Data.fromBytes(await file.bytes());
    try{
     const image=Skia.Image.MakeImageFromEncoded(data);
     if(!image)throw new Error('No se pudo crear el collage.');
     try{draw(canvas,slot,photo,image);surface.flush();}finally{image.dispose();}
    }finally{data.dispose();}
   }finally{file.delete();}
  }
  const snapshot=surface.makeImageSnapshot();
  try{return snapshot.encodeToBytes(ImageFormat.JPEG,95);}finally{snapshot.dispose();}
 }finally{surface.dispose();}
}

export async function saveCollage(project:Project,onPage:(page:number)=>void){
 const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
 if(!permission.granted)throw new Error('Permite que Granea guarde fotos en los ajustes del dispositivo.');
 const id=Date.now().toString(),total=pageCount(project);
 for(let page=0;page<total;page++){
  const file=new File(Paths.cache,filename(id,page,total));
  try{
   const bytes=await renderPage(project,page);
   file.create();
   await file.write(bytes);
   await MediaLibrary.Asset.create(file.uri);
   onPage(page+1);
  }finally{if(file.exists)file.delete();}
 }
}
