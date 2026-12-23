import {router} from 'expo-router';
import {useState} from 'react';
import {AnalogCameraScreen} from './analog-camera-screen';
import {DevelopPrint} from './develop-print';
import {addCapture,importCapture} from './import-capture';
import {useEditing} from '../editor/editing-provider';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';

export function CameraScreen(){
 const t=useTranslation();
 const {db,setDB,importBlocked}=useCatalog();
 const {openPhoto}=useEditing();
 const [print,setPrint]=useState<Photo>();
 return <>
  <AnalogCameraScreen developing={!!print} back={()=>router.back()} onCapture={async(assets,look,gear,shotAt)=>{
   if(importBlocked())return 0;
   const photos=await importCapture(assets.map(({uri,fileName,width,height})=>({uri,name:fileName??undefined,width,height})),look,gear,t,shotAt);
   const first=photos[0];
   if(!first)return 0;
   setDB(library=>addCapture(library,photos,gear.roll,t));
   if(gear.keepOriginal||gear.keepDeveloped){
    const {saveToGallery}=await import('./gallery');
    await saveToGallery(photos,gear,db.settings,t);
   }
   const motion=!!first.edit.composition;
   if(look.profile==='instant'&&!motion)setPrint(first);
   else openPhoto(first.id,motion?'Composición':undefined);
   return photos.length;
  }}/>
  {print&&<DevelopPrint photo={print} done={()=>{setPrint(undefined);openPhoto(print.id);}}/>}
 </>;
}
