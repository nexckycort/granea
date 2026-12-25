import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {Group,ToggleRow} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {galleryAlbumState,setGalleryAlbum,type GalleryAlbumState} from '../lib/gallery';
import {failureActions} from '../lib/permissions';
import {reportError} from '../lib/report-error';

const explanation=Platform.OS==='ios'
 ?'Las fotos que guardes en la fototeca aparecerán también en un álbum llamado Granea. iOS te pedirá acceso completo, y Granea solo lo usa para ese álbum.'
 :'Las fotos que guardes en la galería irán a una carpeta llamada Granea.';
const blocked='Granea no tiene acceso completo a tu fototeca, así que las fotos se guardan fuera del álbum. Actívalo otra vez para dar el acceso.';

export function GalleryAlbum(){
 const t=useTranslation();
 const [state,setState]=useState<GalleryAlbumState>();
 const changing=useRef(false);
 useEffect(()=>{
  let active=true;
  galleryAlbumState().then(next=>{if(active)setState(next);},error=>{reportError('gallery-album',error);if(active)setState('off');});
  return ()=>{active=false;};
 },[]);
 async function change(on:boolean){
  if(changing.current)return;
  changing.current=true;
  try{
   await setGalleryAlbum(on);
   setState(on?'on':'off');
  }catch(error){
   reportError('gallery-album',error);
   setState(await galleryAlbumState().catch(()=>'off' as const));
   showDialog(t('Álbum Granea'),error instanceof Error?t(error.message):undefined,failureActions(error,t));
  }finally{changing.current=false;}
 }
 if(!state)return null;
 return <Group><ToggleRow title={t('Álbum Granea')} subtitle={t(state==='blocked'?blocked:explanation)} value={state==='on'} onChange={on=>{void change(on);}} divider={false}/></Group>;
}
