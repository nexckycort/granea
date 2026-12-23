import {router,useNavigation} from 'expo-router';
import {useEffect,useState} from 'react';
import {useBrowser} from '../library/browser-provider';
import {CameraScreen} from './camera-screen';

/**
 * Where the camera tile of the system lands. The camera is a tab of the library, so the link opens that tab.
 * With another screen in between, such as an editor with unsaved changes, the camera opens on top and goes back to it.
 */
export function CameraLink(){
 const navigation=useNavigation();
 const {setTab}=useBrowser().browser;
 const [onTop]=useState(()=>!!navigation.getState()?.routes.some(({name})=>name!=='index'&&name!=='camera'));
 useEffect(()=>{
  if(onTop)return;
  setTab('Cámara');
  router.dismissTo('/');
 },[onTop,setTab]);
 return onTop?<CameraScreen back={()=>router.back()}/>:null;
}
