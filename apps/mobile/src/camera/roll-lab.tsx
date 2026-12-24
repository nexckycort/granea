import {useCallback,useEffect,useRef,useState} from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import {Film} from 'lucide-react-native';
import {Button,Txt} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import type {ImportItem} from '../library/storage';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import {captureOptions,type CameraPreferences} from './analog-camera';
import type {Gear,Roll} from './film';
import {addCapture,discardPhotos,importCapture} from './import-capture';
import {keepNegative,markDeveloped,pendingRolls,sweepDeveloped,type PendingRoll} from './pending-rolls';
import {reportError} from '../lib/report-error';

/** The library is written shortly after it changes. A sweep that runs too early only leaves the work to the next visit. */
const sweepDelay=2000;

export function useRollLab(gear:Gear,onDeveloped:(rollId:string)=>void){
 const t=useTranslation();
 const {db,setDB,importBlocked}=useCatalog();
 const photos=useLatest(db.photos);
 const [rolls,setRolls]=useState<PendingRoll[]>([]);
 const [progress,setProgress]=useState<{done:number;total:number}>();
 const busy=useRef(false);

 const refresh=useCallback(async(added:Photo[]=[])=>{
  const pending=await pendingRolls(new Set([...photos.current,...added].map(photo=>photo.id)));
  setRolls(pending);
  return pending;
 },[photos]);
 useEffect(()=>{void sweepDeveloped().catch(()=>{}).then(()=>refresh()).catch(()=>{});},[refresh]);

 async function develop({roll,negatives,count}:PendingRoll){
  if(busy.current||importBlocked())return;
  busy.current=true;
  setProgress({done:0,total:count});
  const developed:Photo[]=[];
  let failed=0;
  try{
   for(const negative of negatives){
    try{
     const {prefs,seed,created,frames}=negative;
     const imported=await importCapture(frames,captureOptions(prefs,seed),{roll,drive:prefs.drive},t,created);
     try{await markDeveloped(negative,imported.map(photo=>photo.id));}
     catch(error){discardPhotos(imported);throw error;}
     // Each shot enters the library on its own, so an interrupted roll keeps what was already developed.
     setDB(library=>addCapture(library,imported,roll,t,new Date(created)));
     developed.push(...imported);
    }catch(error){
     reportError('develop-roll',error);
     console.warn('Granea: could not develop a photo',error instanceof Error?error.message:error);
     failed+=negative.frames.length;
    }
    setProgress({done:developed.length+failed,total:count});
   }
   if(developed.length){
    if(gear.keepOriginal||gear.keepDeveloped){
     const {saveToGallery}=await import('./gallery');
     await saveToGallery(developed,gear,db.settings,t);
    }
    onDeveloped(roll.id);
    setTimeout(()=>{void sweepDeveloped().catch(()=>{});},sweepDelay);
   }
   await refresh(developed);
  }finally{
   busy.current=false;
   setProgress(undefined);
  }
  showDialog(t(developed.length?'Rollo revelado':'No se pudo revelar el rollo'),[
   developed.length?t('Fotos nuevas en la biblioteca: {count}.',{count:developed.length}):'',
   failed?t('Fotos sin revelar: {count}. Siguen guardadas para intentarlo de nuevo.',{count:failed}):'',
  ].filter(Boolean).join('\n'));
 }

 function ask(pending:PendingRoll){
  showDialog(t('Revelar rollo'),t('Hay {count} de {size} fotos. Al revelar, el rollo termina y sus fotos pasan a la biblioteca.',{count:pending.count,size:pending.roll.size}),[
   {text:t('Todavía no'),style:'cancel'},
   {text:t('Revelar'),onPress:()=>void develop(pending).catch(error=>showDialog(t('No se pudo revelar el rollo'),error instanceof Error?error.message:String(error)))},
  ]);
 }

 /** Stores a capture without showing it, and offers to develop the roll once it is full. */
 async function keep(assets:ImportItem[],prefs:CameraPreferences,roll:Roll,seed:number){
  await keepNegative(assets,prefs,roll,seed);
  const pending=await refresh().catch(()=>[]);
  const current=pending.find(item=>item.roll.id===roll.id);
  if(current&&roll.used+assets.length>=roll.size)ask(current);
 }
 return {rolls,progress,ask,keep};
}

export function PendingRolls({rolls,onPress}:{rolls:PendingRoll[];onPress:(roll:PendingRoll)=>void}){
 const t=useTranslation();
 return rolls.map(item=><Button key={item.roll.id} secondary icon={Film} style={styles.roll} onPress={()=>onPress(item)}>
  {t('Revelar rollo · {count}/{size}',{count:item.count,size:item.roll.size})}
 </Button>);
}

/** Blocks the camera while photos are written. It is a view, because iOS can drop a modal opened as another one closes. */
export function CameraBusy({children}:{children:string}){
 useEffect(()=>{
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>true);
  return()=>subscription.remove();
 },[]);
 return <View accessibilityViewIsModal style={styles.busy}><ActivityIndicator color={C.amber}/><Txt>{children}</Txt></View>;
}

const styles=StyleSheet.create({
 roll:{marginHorizontal:16},
 busy:{position:'absolute',inset:0,backgroundColor:'#000c',alignItems:'center',justifyContent:'center',gap:14},
});
