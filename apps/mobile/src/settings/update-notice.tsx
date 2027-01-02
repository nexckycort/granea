import {usePathname} from 'expo-router';
import * as Updates from 'expo-updates';
import {useEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {useDeveloper} from '../camera/develop-provider';
import {useScreenCovered} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {useTranslation} from '../i18n/language-provider';
import {placeOf} from '../import/incoming';
import {useImports} from '../import/imports-provider';
import {useCatalog} from '../library/catalog-provider';
import {reportError} from '../lib/report-error';
import {useLatest} from '../lib/use-latest';
import {checkForUpdates} from './update-check';
import {createUpdateRefresh,restartToUpdate} from './update-refresh';

const refresh=createUpdateRefresh(()=>checkForUpdates(Updates,()=>{}));

/**
 * Offers to restart once an update has been downloaded, only on the library, where nothing is half done.
 * Without an answer the update applies on the next launch. The launch itself never waits for the network.
 */
export function UpdateNotice(){
 const t=useTranslation();
 const pathname=usePathname();
 const covered=useScreenCovered();
 const developer=useDeveloper();
 const {commit,readOnly,entry}=useCatalog();
 const {pending,pickerOpen}=useImports();
 const {isUpdatePending}=Updates.useUpdates();
 const place=placeOf({pathname,modal:covered,importing:pickerOpen||pending.length>0});
 const ready=isUpdatePending&&entry!=='welcome'&&pathname==='/'&&place==='free';

 function restart(){
  restartToUpdate({
   hold:()=>developer.hold(),
   // A library that could not be read must never be written.
   save:async()=>{if(!readOnly)await commit(library=>library,async()=>{},async()=>{});},
   reload:()=>Updates.reloadAsync(),
  }).catch((error:unknown)=>{
   reportError('updates.restart',error);
   showToast(t('Cierra y vuelve a abrir Granea para aplicarla.'));
  });
 }
 const latest=useLatest({t,restart});
 const offered=useRef(false);
 useEffect(()=>{
  if(!ready||offered.current)return undefined;
  offered.current=true;
  const {t}=latest.current;
  // Leaving the library takes the offer away, so a restart cannot interrupt an edit.
  return showToast(t('Actualización lista'),{text:t('Reiniciar'),onPress:()=>latest.current.restart()});
 },[ready,latest]);
 useEffect(()=>{
  if(!Updates.isEnabled)return undefined;
  const state=AppState.addEventListener('change',next=>{if(next==='active')void refresh();});
  return ()=>state.remove();
 },[]);
 return null;
}
