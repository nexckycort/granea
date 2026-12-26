import {useFocusEffect} from 'expo-router';
import {useCallback} from 'react';
import {BackHandler} from 'react-native';
import type {LibraryBrowser} from './use-library-browser';

export function useLibraryBack(browser:LibraryBrowser){
 const {tab,setTab,leaveCamera,selection,finishSelection,recipeFor,chooseTool,album,setAlbum,section,setSection}=browser;
 useFocusEffect(useCallback(()=>{
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
   if(tab==='Cámara')leaveCamera();
   else if(tab!=='Fotos')setTab('Fotos');
   else if(selection){
    finishSelection();
    if(recipeFor){setTab('Presets');}
   }else if(chooseTool){
    finishSelection();
    setTab('Presets');
   }else if(album)setAlbum(null);
   else if(section!=='Recientes')setSection('Recientes');
   else return false;
   return true;
  });
  return ()=>subscription.remove();
 },[tab,setTab,leaveCamera,selection,finishSelection,recipeFor,chooseTool,album,setAlbum,section,setSection]));
}
