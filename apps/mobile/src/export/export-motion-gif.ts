import {temporaryOutput} from './temporary-output';
import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {FrameResources} from '../render/frame-resources';
import {renderFile} from '../render/engine';
import {checkExportSignal,type ExportSettings} from './export-plan';
import {uid,type Photo} from '../editor/model';
import {defaultMotion} from '../composition/photo-motion';

type PhotoGifModule={encode(frames:string[],outputUri:string,delayCentiseconds:number):Promise<string>};

const frameCount=12;

export async function exportMotionGif(photo:Photo,settings:ExportSettings,shareTitle:string,signal:AbortSignal,onProgress:(value:number)=>void){
 const composition=photo.edit.composition;
 if(composition?.kind!=='wiggle'&&composition?.kind!=='parallax')throw new Error('Selecciona un proyecto de foto en movimiento.');
 const encoder=requireOptionalNativeModule<PhotoGifModule>('GraneaPhotoGif');
 if(!encoder)throw new Error('Esta versión de Granea no incluye el codificador GIF.');
 if(!await Sharing.isAvailableAsync())throw new Error('Compartir no está disponible en este dispositivo.');

 const motion=composition.motion??defaultMotion;
 // Frames are at most 640 px, so the 1280 px previews are sharp enough and decode once for all frames.
 const source={...photo,uri:photo.preview};
 const second={...composition.source,uri:composition.source.preview};
 const resources=new FrameResources();
 const frames:string[]=[];
 const output=new File(Paths.cache,'granea-motion-'+uid()+'.gif');
 const gif=temporaryOutput(()=>{if(output.exists)output.delete();});
 try{
  for(let frame=0;frame<frameCount;frame++){
   checkExportSignal(signal);
   const phase=frame/frameCount;
   const edit={...photo.edit,composition:{...composition,source:second,motion:{...motion,phase}}};
   frames.push(await renderFile(source,edit,{...settings,format:'PNG',size:'Original'},signal,640,resources));
   checkExportSignal(signal);
   onProgress((frame+1)/(frameCount+1));
  }
  checkExportSignal(signal);
  const delay=Math.max(2,Math.min(200,Math.round(100/(motion.speed*frameCount))));
  const uri=await encoder.encode(frames,output.uri,delay);
  checkExportSignal(signal);
  onProgress(1);
  gif.handOff();
  await Sharing.shareAsync(uri,{mimeType:'image/gif',UTI:'com.compuserve.gif',dialogTitle:shareTitle});
 }finally{
  resources.dispose();
  for(const uri of frames){try{new File(uri).delete();}catch{}}
  gif.release();
 }
}
