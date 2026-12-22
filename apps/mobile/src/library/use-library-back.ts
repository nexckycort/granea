import {useFocusEffect} from 'expo-router';
import {useCallback} from 'react';
import {BackHandler} from 'react-native';
import type {LibraryBrowser} from './use-library-browser';

export function useLibraryBack(browser:LibraryBrowser){
 const {tab,setTab,selection,finishSelection,recipeFor,setRecipeFor,chooseTool,setChooseTool,album,setAlbum,section,setSection}=browser;
 useFocusEffect(useCallback(()=>{
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
   if(tab!=='Fotos')setTab('Fotos');
   else if(selection){
    finishSelection();
    if(recipeFor){setRecipeFor(null);setTab('Presets');}
   }else if(chooseTool){
    setChooseTool(null);
    setTab('Herramientas');
   }else if(album)setAlbum(null);
   else if(section!=='Recientes')setSection('Recientes');
   else return false;
   return true;
  });
  return ()=>subscription.remove();
 },[tab,setTab,selection,finishSelection,recipeFor,setRecipeFor,chooseTool,setChooseTool,album,setAlbum,section,setSection]));
}
