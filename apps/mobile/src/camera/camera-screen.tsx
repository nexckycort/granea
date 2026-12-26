import {isCapture} from './captured-photos';
import {router,useIsFocused} from 'expo-router';
import {useEffect,useRef,useState} from 'react';
import {AnalogCameraScreen} from './analog-camera-screen';
import {DevelopPrint} from './develop-print';
import {useDeveloper} from './develop-provider';
import {addCapture,importCapture} from './import-capture';
import {queueNegative} from './pending-rolls';
import {useModalOpen} from '../components/ui/dialog';
import {useEditing} from '../editor/editing-provider';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {useLatest} from '../lib/use-latest';

type Props={back:()=>void;/** Reports when leaving would interrupt photos being stored. */onLock?:(locked:boolean)=>void};

export function CameraScreen({back,onLock}:Props){
 const t=useTranslation();
 const {db,setDB,importBlocked}=useCatalog();
 const {openPhoto}=useEditing();
 const developer=useDeveloper();
 const focused=useIsFocused();
 const modal=useModalOpen();
 const [print,setPrint]=useState<Photo>();
 const [last,setLast]=useState<string>();
 /** The press whose photo opens on its own, which any other use of the camera cancels. */
 const followed=useRef<string>(undefined);
 const stay=()=>{followed.current=undefined;};

 /** A pair opens where its halves are placed, and instant film comes out of the camera. Other photos never interrupt the viewfinder. */
 function show(photo:Photo){
  if(photo.edit.composition)openPhoto(photo.id,'Composición');
  else if(photo.cameraLook?.profile==='instant')setPrint(photo);
 }
 const developed=useLatest((id:string,[first]:Photo[])=>{
  if(!first)return;
  setLast(first.id);
  if(followed.current!==id)return;
  stay();
  if(focused&&!modal)show(first);
 });
 useEffect(()=>developer.onDeveloped((id,photos)=>developed.current(id,photos)),[developer,developed]);

 return <>
  <AnalogCameraScreen latest={db.photos.find(isCapture)} openCaptures={()=>{stay();router.push('/captures');}} developing={!!print} back={back} onLock={onLock} onUse={stay}
   openLast={last!==undefined&&db.photos.some(photo=>photo.id===last)?()=>openPhoto(last):undefined}
   onCapture={async(assets,shot)=>{
    if(importBlocked())return false;
    await developer.keep(async()=>{
     const id=await queueNegative(assets,shot);
     followed.current=id;
     return {id,frames:assets.length};
    });
    return true;
   }}
   onPick={async(assets,look)=>{
    if(importBlocked())return;
    const resume=await developer.hold();
    try{
     const photos=await importCapture(assets.map(({uri,fileName,width,height})=>({uri,name:fileName??undefined,width,height})),look,{},t);
     const first=photos[0];
     if(!first)return;
     setDB(library=>addCapture(library,photos,undefined,t));
     if(look.profile==='instant')setPrint(first);
     else openPhoto(first.id);
    }finally{resume();}
   }}/>
  {print&&<DevelopPrint photo={print} done={()=>{setPrint(undefined);openPhoto(print.id);}}/>}
 </>;
}
