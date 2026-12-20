import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {renderFile} from './engine';
import {checkExportSignal} from './exportPlan';
import {uid,type Photo,type Settings} from './model';
import {defaultMotion} from './photoMotion';

type PhotoGifModule={encode(frames:string[],outputUri:string,delayCentiseconds:number):Promise<string>};

const frameCount=12;

export async function exportMotionGif(photo:Photo,settings:Settings,signal:AbortSignal,onProgress:(value:number)=>void){
 const composition=photo.edit.composition;
 if(composition?.kind!=='wiggle'&&composition?.kind!=='parallax')throw new Error('Select a photo motion project.');
 const encoder=requireOptionalNativeModule<PhotoGifModule>('GraneaPhotoGif');
 if(!encoder)throw new Error('Rebuild Granea to enable the native GIF encoder.');
 if(!await Sharing.isAvailableAsync())throw new Error('Sharing is unavailable on this device.');

 const motion=composition.motion??defaultMotion;
 const frames:string[]=[];
 const output=new File(Paths.cache,'granea-motion-'+uid()+'.gif');
 let sharing=false;
 try{
  for(let frame=0;frame<frameCount;frame++){
   checkExportSignal(signal);
   const phase=frame/frameCount;
   const edit={...photo.edit,composition:{...composition,motion:{...motion,phase}}};
   frames.push(await renderFile(photo,edit,{...settings,format:'PNG',size:'Original'},signal,640));
   onProgress((frame+1)/(frameCount+1));
  }
  checkExportSignal(signal);
  const delay=Math.max(2,Math.min(200,Math.round(100/(motion.speed*frameCount))));
  const uri=await encoder.encode(frames,output.uri,delay);
  checkExportSignal(signal);
  onProgress(1);
  sharing=true;
  await Sharing.shareAsync(uri,{mimeType:'image/gif',UTI:'com.compuserve.gif',dialogTitle:'Share animated photo'});
 }finally{
  for(const uri of frames){try{new File(uri).delete();}catch{}}
  if(!sharing){try{if(output.exists)output.delete();}catch{}}
 }
}
