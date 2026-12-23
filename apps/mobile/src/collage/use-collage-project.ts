import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {uid} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {createAutosave} from './autosave';
import type {Board} from './composition';
import {hasContent,type CollageKind} from './project-codec';
import {releaseFiles,writeCollage,type SavedCollage} from './project-files';
import type {Scale} from './resolution';

type Draft={board:Board;scale:Scale};
type Active={id:string;name:string;saved:boolean;last?:Draft};

/** Saves the open board as it changes, and before the app or the screen goes away. */
export function useCollageProject(kind:CollageKind){
 const t=useTranslation();
 const active=useRef<Active>(undefined);
 const report=useLatest(()=>showDialog(t('No se pudo guardar el proyecto.'),t('Libera espacio en el dispositivo e inténtalo de nuevo.')));
 const [autosave]=useState(()=>{
  // Every edit tries again. One message per failure streak is enough.
  let failing=false;
  return createAutosave<SavedCollage>(async entry=>{
   await writeCollage(entry);
   failing=false;
  },error=>{
   console.warn('Granea: collage write failed',error instanceof Error?error.message:error);
   if(!failing)report.current();
   failing=true;
  });
 });
 useEffect(()=>{
  const listener=AppState.addEventListener('change',state=>{if(state!=='active')void autosave.flush();});
  return ()=>{
   listener.remove();
   void autosave.flush().then(releaseFiles);
  };
 },[autosave]);
 const start=useCallback((name:string)=>{active.current={id:uid(),name:name.slice(0,80),saved:false};},[]);
 const open=useCallback(({id,project}:SavedCollage,draft:Draft)=>{
  active.current={id,name:project.name,saved:true,last:draft};
 },[]);
 const change=useCallback((draft:Draft)=>{
  const project=active.current;
  if(!project||(project.last?.board===draft.board&&project.last.scale===draft.scale))return;
  project.last=draft;
  // An untouched template is not worth a project.
  if(!project.saved&&!hasContent(draft.board))return;
  project.saved=true;
  autosave.change({id:project.id,project:{kind,name:project.name,updated:Date.now(),...draft}});
 },[autosave,kind]);
 /** Resolves to false when the last changes are not on disk. The board then stays open. */
 const close=useCallback(async()=>{
  if(!await autosave.flush())return false;
  active.current=undefined;
  await releaseFiles();
  return true;
 },[autosave]);
 const discard=useCallback(()=>{
  autosave.discard();
  active.current=undefined;
  void releaseFiles();
 },[autosave]);
 return {start,open,change,close,discard,flush:autosave.flush};
}
