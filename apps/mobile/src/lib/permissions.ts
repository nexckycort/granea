import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import {Linking,Platform} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import type {Action} from '../components/ui/dialog-store';
import type {Translate} from '../i18n/copy';
import {PermissionError} from './permission-error';

const cameraDenied='Permite el acceso a la cámara en los ajustes del dispositivo.';

/** Asks for permission to add photos. Only the album in `albumAccess` needs more than that. */
export async function requireGallery(){
 const {granted}=await MediaLibrary.requestPermissionsAsync(true,['photo']);
 if(!granted)throw new PermissionError('Permite que Granea guarde fotos en los ajustes del dispositivo.');
}

/**
 * Whether Granea may put its photos in an album. Android lets an app move the photos it saved without reading the
 * gallery. iOS has no album access below full access to the photo library, and `ask` requests it.
 */
export async function albumAccess(ask=false){
 if(Platform.OS!=='ios')return true;
 const {granted,accessPrivileges}=await (ask?MediaLibrary.requestPermissionsAsync(false):MediaLibrary.getPermissionsAsync(false));
 return granted&&accessPrivileges==='all';
}

export async function requireCamera(){
 const {granted}=await ImagePicker.requestCameraPermissionsAsync();
 if(!granted)throw new PermissionError(cameraDenied);
}

export function openSettings(){
 Linking.openSettings().catch(()=>{});
}

/** Dialog buttons for a failure: a way to the system settings when a permission caused it. */
export function failureActions(error:unknown,t:Translate):Action[]{
 if(!(error instanceof PermissionError))return [];
 return [{text:t('Cancelar'),style:'cancel'},{text:t('Abrir ajustes'),onPress:openSettings}];
}

export function showCameraDenied(t:Translate){
 showDialog(t('Cámara'),t(cameraDenied),failureActions(new PermissionError(cameraDenied),t));
}
