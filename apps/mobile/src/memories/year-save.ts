import {FilterMode,ImageFormat,MipmapMode,Skia} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import {uid} from '../editor/model';
import {checkExportSignal} from '../export/export-plan';
import {requireGallery} from '../lib/permissions';
import {withRenderedImage} from '../render/engine';
import {exportScale,pageWidth,type PageLayout} from './year-layout';
import {paintPage,type Faces} from './year-paint';

type Events={signal:AbortSignal;onProgress:(photos:number)=>void;onSaved:(pages:number)=>void};

/**
 * Renders every page and then adds them all to the gallery, so a photo that fails does not leave half a set behind.
 * One surface serves all pages and one original is decoded at a time, so memory does not grow with the set.
 */
export async function saveYear(pages:readonly PageLayout[],faces:Faces,{signal,onProgress,onSaved}:Events){
 const [first]=pages;
 if(!first)return;
 await requireGallery();
 const files:File[]=[];
 const surface=Skia.Surface.Make(Math.round(pageWidth*exportScale),Math.round(first.height*exportScale));
 if(!surface)throw new Error('No se pudo crear el collage.');
 let released=false;
 const release=()=>{if(!released){released=true;surface.dispose();}};
 try{
  const canvas=surface.getCanvas();
  canvas.scale(exportScale,exportScale);
  let done=0;
  for(const page of pages){
   checkExportSignal(signal);
   paintPage(canvas,page,pageWidth,faces);
   for(const {photo,x,y,width,height} of page.photos){
    await withRenderedImage(photo,Math.ceil(Math.max(width,height)*exportScale),image=>{
     canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(x,y,width,height),FilterMode.Linear,MipmapMode.None);
     surface.flush();
    },signal);
    onProgress(++done);
   }
   surface.flush();
   const snapshot=surface.makeImageSnapshot();
   let bytes:Uint8Array;
   try{bytes=snapshot.encodeToBytes(ImageFormat.JPEG,95);}
   finally{snapshot.dispose();}
   const file=new File(Paths.cache,'granea-'+uid()+'.jpg');
   files.push(file);
   file.create();
   await file.write(bytes);
  }
  release();
  for(const [index,file] of files.entries()){
   checkExportSignal(signal);
   await MediaLibrary.Asset.create(file.uri);
   onSaved(index+1);
  }
 }finally{
  release();
  for(const file of files){try{if(file.exists)file.delete();}catch{}}
 }
}
