import {router} from 'expo-router';
import {useState} from 'react';
import {File} from 'expo-file-system';
import {makeNegative} from './analog-camera';
import {AnalogCameraScreen} from './analog-camera-screen';
import {DevelopPrint} from './develop-print';
import {useEditing} from '../editor/editing-provider';
import {addStep,type Photo} from '../editor/model';
import {defaultFraming} from '../composition/composition';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {importOne} from '../library/storage';

export function CameraScreen(){
 const t=useTranslation();
 const {setDB,importBlocked}=useCatalog();
 const {openPhoto}=useEditing();
 const [print,setPrint]=useState<Photo>();
 return <>
  <AnalogCameraScreen developing={!!print} back={()=>router.back()} onCapture={async(assets,look,gear)=>{
   if(importBlocked())return 0;
   const photos:Photo[]=[];
   const roll=gear.roll;
   try{
    for(const asset of assets){
     const imported=await importOne({uri:asset.uri,name:asset.fileName??undefined,width:asset.width,height:asset.height},t);
     photos.push(makeNegative({...imported,albumId:roll?.id},look));
    }
   }catch(error){
    for(const photo of photos)for(const uri of [photo.uri,photo.preview,photo.thumb]){
     if(uri)try{new File(uri).delete();}catch{}
    }
    throw error;
   }
   const motion=gear.drive==='Movimiento ×2'&&photos.length===2;
   if(motion){
    const {uri,preview,width,height}=photos[1];
    photos[0]=addStep(photos[0],{...photos[0].edit,composition:{
     kind:'wiggle',source:{uri,preview,width,height},first:defaultFraming,second:defaultFraming,blend:'Normal',opacity:50,swapped:false,
    }},t('Movimiento ×2'));
   }
   setDB(value=>({...value,photos:[...photos,...value.photos],
    albums:roll&&!value.albums.some(a=>a.id===roll.id)
     ?[{id:roll.id,name:t('Rollo {count}',{count:roll.size})+' · '+new Date().toLocaleString()},...value.albums]:value.albums}));
   if(look.profile==='instant'&&!motion)setPrint(photos[0]);
   else openPhoto(photos[0].id,motion?'Composición':undefined);
   return photos.length;
  }}/>
  {print&&<DevelopPrint photo={print} done={()=>{setPrint(undefined);openPhoto(print.id);}}/>}
 </>;
}
