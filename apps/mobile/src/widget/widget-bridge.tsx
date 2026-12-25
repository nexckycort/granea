import {addEventListener,getLinkingURL} from 'expo-linking';
import {router,usePathname} from 'expo-router';
import {useEffect} from 'react';
import {AppState} from 'react-native';
import {useModalOpen} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {useEditing} from '../editor/editing-provider';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {placeOf} from '../import/incoming';
import {useImports} from '../import/imports-provider';
import {useCatalog} from '../library/catalog-provider';
import {useLatest} from '../lib/use-latest';
import {photoWidget} from './photo-widget';
import {widgetModule} from './widget-module';
import {decodeWidgetLink} from './widget-plan';

/** The link that started the app is opened once, even if this mounts again. */
let started=false;

/** Opens the photo tapped on the widget, and tells the widget what the app is doing. */
export function WidgetBridge(){
 const t=useTranslation();
 const language=useLanguage();
 const pathname=usePathname();
 const modal=useModalOpen();
 const {db,entry}=useCatalog();
 const {active,openPhoto}=useEditing();
 const {pending,pickerOpen}=useImports();
 const place=placeOf({pathname,modal,importing:pickerOpen||pending.length>0});

 function open(url:string|null){
  const link=decodeWidgetLink(url);
  if(!link||entry==='welcome')return;
  // The library may no longer have the photo, so an unknown id only opens Granea.
  const photo=db.photos.find(({id})=>id===link.photo);
  if(place!=='free'){
   if(photo&&!(pathname==='/editor'&&active?.id===photo.id))showToast(t('Termina lo que tienes abierto para ver la foto del widget.'));
   return;
  }
  if(pathname!=='/')router.dismissTo('/');
  if(photo)openPhoto(photo.id);
 }
 const latest=useLatest(open);
 useEffect(()=>{
  const subscription=addEventListener('url',({url})=>latest.current(url));
  if(!started){started=true;latest.current(getLinkingURL());}
  return ()=>subscription.remove();
 },[latest]);

 const working=place==='busy'||place==='importing';
 useEffect(()=>photoWidget?.setBusy(working),[working]);
 useEffect(()=>photoWidget?.speak(language),[language]);
 useEffect(()=>{
  const changes=widgetModule?.addListener('onChange',()=>photoWidget?.wake());
  const state=AppState.addEventListener('change',next=>{if(next==='active')photoWidget?.wake();});
  return ()=>{changes?.remove();state.remove();};
 },[]);
 return null;
}
