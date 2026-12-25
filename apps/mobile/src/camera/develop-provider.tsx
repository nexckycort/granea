import {createContext,useEffect,useState,useSyncExternalStore,type ReactNode} from 'react';
import {AppState} from 'react-native';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {savedPhotos} from '../library/saved-photos';
import {reportError} from '../lib/report-error';
import {useLatest} from '../lib/use-latest';
import {useRequiredContext} from '../lib/use-required-context';
import {createDarkroom,type Catalog} from './darkroom-queue';
import {createDeveloper,type Developer} from './develop-runner';

const Context=createContext<Developer|null>(null);
export const useDeveloper=()=>useRequiredContext(Context,'DevelopProvider');
export function useDevelopQueue(){
 const {subscribe,queue}=useDeveloper();
 return useSyncExternalStore(subscribe,queue);
}

/** Develops the photos of the camera behind every screen, and picks up on launch what the last session left. */
export function DevelopProvider({children}:{children:ReactNode}){
 const t=useTranslation();
 const {db,setDB,readOnly}=useCatalog();
 const catalog=useLatest<Catalog>({db,setDB,t});
 const [developer]=useState(()=>createDeveloper(createDarkroom(()=>catalog.current)));
 useEffect(()=>{
  // The negatives wait on disk until the library can be read again.
  if(readOnly)return undefined;
  const follow=(state:string)=>state==='active'?developer.wake():developer.sleep();
  follow(AppState.currentState==='background'||AppState.currentState==='inactive'?AppState.currentState:'active');
  const app=AppState.addEventListener('change',follow);
  const unsubscribe=savedPhotos.subscribe(developer.check);
  developer.find().catch((error:unknown)=>reportError('develop-queue',error));
  return ()=>{app.remove();unsubscribe();developer.sleep();};
 },[developer,readOnly]);
 useEffect(()=>developer.check(),[developer,db.photos]);
 return <Context value={developer}>{children}</Context>;
}
