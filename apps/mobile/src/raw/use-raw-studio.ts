import {Skia,type SkImage} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';
import {useEffect,useRef,useState} from 'react';
import {isObject,finite} from '../lib/validate';
import {rawErrorMessage} from '../import/raw-file';
import {developCopy,developPreview,discardDeveloped} from './raw-files';
import {latestOnly,type Balance,type Negative,type RawSettings} from './raw-model';
import {reportError} from '../lib/report-error';

const previewSide=1280;
type Preview={image:SkImage;settings:RawSettings};

async function render(negative:Negative,settings:RawSettings){
 const {uri,result}=await developPreview(negative,settings,previewSide);
 try{
  const data=Skia.Data.fromBytes(await new File(uri).bytes());
  try{
   const image=Skia.Image.MakeImageFromEncoded(data);
   if(!image||!isObject(result)||!finite(result.temperature)||!finite(result.tint))throw new Error('No se pudo revelar el archivo RAW.');
   return {image,recorded:{temperature:result.temperature,tint:result.tint}};
  }finally{data.dispose();}
 }finally{discardDeveloped(uri);}
}

/** Settings being tried on a negative, with a preview developed from the RAW data for each of them. */
export function useRawStudio(negative:Negative){
 const [settings,setSettings]=useState(negative.settings);
 const [preview,setPreview]=useState<Preview|null>(null);
 // The white balance recorded by the camera, known once the first preview is ready.
 const [recorded,setRecorded]=useState<Balance|null>(null);
 const [failure,setFailure]=useState<{settings:RawSettings;message:string}|null>(null);
 const [saving,setSaving]=useState(false);
 const queue=useRef<ReturnType<typeof latestOnly<RawSettings>>|null>(null);

 useEffect(()=>{
  let active=true;
  const jobs=latestOnly<RawSettings>(async next=>{
   try{
    const {image,recorded:light}=await render(negative,next);
    if(!active)return;
    setPreview({image,settings:next});
    setRecorded(current=>current??light);
   }catch(error){
    reportError('raw-develop',error);
    if(active)setFailure({settings:next,message:rawErrorMessage(error)});
   }
  });
  queue.current=jobs;
  return()=>{active=false;jobs.stop();};
 },[negative]);
 useEffect(()=>queue.current?.push(settings),[settings]);

 /** Develops at full size and hands over the file. Rejects with a message ready to translate. */
 async function save(deliver:(uri:string)=>Promise<void>){
  setSaving(true);
  try{
   const uri=await developCopy(negative,settings).catch((error:unknown)=>{reportError('raw-copy',error);throw new Error(rawErrorMessage(error));});
   try{await deliver(uri);}finally{discardDeveloped(uri);}
  }finally{setSaving(false);}
 }
 const error=failure?.settings===settings?failure.message:null;
 return {settings,setSettings,image:preview?.image??null,recorded,error,saving,developing:!error&&preview?.settings!==settings,save};
}
