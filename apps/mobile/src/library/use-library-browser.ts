import {useCallback,useMemo,useReducer,useState} from 'react';
import {photoSelection} from './photo-selection';
import type {Panel} from '../editor/editor-categories';
import type {Recipe} from '../editor/model';

const none:string[]=[];
const libraryTabs=['Fotos','Presets','Cámara','Collages'] as const;
export type LibraryTab=typeof libraryTabs[number];
export const isLibraryTab=(value:string):value is LibraryTab=>(libraryTabs as readonly string[]).includes(value);

/** Navigation and selection state of the library, shared by the library screen and the app sheets. */
export function useLibraryBrowser(){
 const [navigation,navigate]=useState<{tab:LibraryTab;previous:Exclude<LibraryTab,'Cámara'>}>({tab:'Fotos',previous:'Fotos'});
 const {tab,previous}=navigation;
 const changeTab=useCallback((next:LibraryTab)=>navigate(state=>({
  tab:next,previous:state.tab==='Cámara'?state.previous:state.tab,
 })),[]);
 const [section,setSection]=useState('Recientes');
 const [album,setAlbum]=useState<string|null>(null);
 const [mode,dispatch]=useReducer(photoSelection,{kind:'browse'});
 const selection=mode.kind==='batch';
 const selected=selection?mode.ids:none;
 const selectedIds=useMemo(()=>new Set(selected),[selected]);
 const recipeFor=selection?mode.recipe:null;
 const chooseTool=mode.kind==='tool'?mode.panel:null;
 const selectionToggle=useCallback((id:string)=>dispatch({type:'toggle',id}),[]);
 const setSelected=useCallback((ids:string[]|((previous:string[])=>string[]))=>dispatch({type:'replace',ids}),[]);
 const startSelection=useCallback(()=>dispatch({type:'start'}),[]);
 const finishSelection=useCallback(()=>dispatch({type:'finish'}),[]);
 const setTab=useCallback((tab:LibraryTab)=>{changeTab(tab);dispatch({type:'finish'});},[changeTab]);
 const leaveCamera=useCallback(()=>setTab(previous),[setTab,previous]);
 const showRecent=useCallback(()=>{changeTab('Fotos');setSection('Recientes');setAlbum(null);},[changeTab]);
 const choosePhotosForRecipe=useCallback((recipe:Recipe)=>{
  showRecent();dispatch({type:'start',recipe});
 },[showRecent]);
 const choosePhotoForTool=useCallback((panel:NonNullable<Panel>)=>{
  showRecent();dispatch({type:'tool',panel});
 },[showRecent]);
 return {
  tab,setTab,leaveCamera,section,setSection,album,setAlbum,selected,selectedIds,setSelected,selection,startSelection,
  recipeFor,chooseTool,choosePhotoForTool,selectionToggle,finishSelection,choosePhotosForRecipe,
 };
}

export type LibraryBrowser=ReturnType<typeof useLibraryBrowser>;
