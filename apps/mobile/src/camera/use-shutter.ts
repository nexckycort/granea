import {File} from 'expo-file-system';
import type {ImagePickerAsset} from 'expo-image-picker';
import {useRef,useState} from 'react';
import {showDialog} from '../components/ui/dialog';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';
import {useLatest} from '../lib/use-latest';
import {flashKind,withScreenFlash} from './screen-flash';
import type {CameraSession} from './use-camera-session';
import type {Shutter} from './viewfinder-touch';

/** `shotAt` is when the first frame was taken, after the countdown. */
export type Capture=(asset:ImagePickerAsset,remaining:ImagePickerAsset[],shotAt:number)=>Promise<void>;
type Phase={kind:'idle'}|{kind:'countdown';seconds:number}|{kind:'shooting';index:number};

export function useShutter({session,timer,count,flash,durable=false,onShoot,prepare,onCapture}:{
 session:CameraSession;timer:number;count:number;flash:boolean;
 /** Frames the sensor has delivered are kept even if the screen closes or the app is left before the end. */durable?:boolean;
 onShoot?:()=>void;/** Runs first, to store changes that are still settling. */prepare:()=>void;onCapture:Capture;
}){
 const t=useTranslation();
 const [phase,setPhase]=useState<Phase>({kind:'idle'});
 const busy=phase.kind!=='idle';
 const capturing=useRef(false);
 const blink=useRef<Shutter>(null);
 // `prepare` can change the look, and the photo belongs to the render that follows.
 const deliver=useLatest(onCapture);

 async function capture(){
  if(!session.started||busy||capturing.current)return;
  if(!count){showDialog(t('No quedan suficientes fotos. Cambia el rollo o el modo de disparo.'));return;}
  capturing.current=true;
  const frames:ImagePickerAsset[]=[];
  const valid=session.begin();
  onShoot?.();
  try{
   prepare();
   for(let seconds=timer;seconds>0;seconds--){
    if(!valid())return;
    setPhase({kind:'countdown',seconds});
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   if(!valid())return;
   const shotAt=Date.now();
   const source=flash?flashKind(session.device):undefined;
   const shoot=async()=>{
    for(let i=0;i<count&&valid();i++){
     setPhase({kind:'shooting',index:i+1});
     const pending=session.photoOutput.capturePhotoToFile({flashMode:source==='unit'?'on':'off'},{});
     blink.current?.blink();
     const photo=await pending;
     const uri='file://'+photo.filePath;
     const rotated=photo.orientation==="left"||photo.orientation==="right";
     frames.push({uri,width:rotated?photo.height:photo.width,height:rotated?photo.width:photo.height});
    }
   };
   // Locks the controls while the screen lights up, before the first photo.
   setPhase({kind:'shooting',index:1});
   let failure:{reason:unknown}|undefined;
   try{await (source==='screen'?withScreenFlash(shoot):shoot());}
   catch(reason){failure={reason};}
   const [first,...rest]=frames;
   if(first&&(durable||(valid()&&!failure)))await deliver.current(first,rest,shotAt);
   if(failure&&valid())throw failure.reason;
  }catch(reason){
   reportError('capture',reason);
   if(valid())showDialog(t('No se pudo capturar la foto'),reason instanceof Error?reason.message:String(reason));
   // Last, because it restarts the camera.
   if(valid())session.fallBack();
  }finally{
   capturing.current=false;
   for(const frame of frames){try{new File(frame.uri).delete();}catch{}}
   if(session.mounted())setPhase({kind:'idle'});
  }
 }
 return {phase,busy,blink,capture};
}
