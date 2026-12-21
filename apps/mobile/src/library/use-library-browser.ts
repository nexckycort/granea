import {useCallback,useState} from 'react';
import type {Panel} from '../editor/editor';
import type {Recipe} from '../editor/model';

const libraryTabs=['Fotos','Presets','Herramientas'] as const;
export type LibraryTab=typeof libraryTabs[number];
export const isLibraryTab=(value:string):value is LibraryTab=>(libraryTabs as readonly string[]).includes(value);

/** Navigation and selection state of the library, shared by the library screen and the app sheets. */
export function useLibraryBrowser(){
 const [tab,setTab]=useState<LibraryTab>('Fotos');
 const [section,setSection]=useState('Recientes');
 const [album,setAlbum]=useState<string|null>(null);
 const [selected,setSelected]=useState<string[]>([]);
 const [selection,setSelection]=useState(false);
 const [recipeFor,setRecipeFor]=useState<Recipe|null>(null);
 const [chooseTool,setChooseTool]=useState<Panel>(null);
 const selectionToggle=useCallback((id:string)=>setSelected(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]),[]);
 const finishSelection=useCallback(()=>{setSelection(false);setSelected([]);},[]);
 const choosePhotosForRecipe=useCallback((recipe:Recipe)=>{
  setRecipeFor(recipe);setTab('Fotos');setSection('Recientes');setAlbum(null);setSelection(true);setSelected([]);
 },[]);
 return {
  tab,setTab,section,setSection,album,setAlbum,selected,setSelected,selection,setSelection,
  recipeFor,setRecipeFor,chooseTool,setChooseTool,selectionToggle,finishSelection,choosePhotosForRecipe,
 };
}

export type LibraryBrowser=ReturnType<typeof useLibraryBrowser>;
