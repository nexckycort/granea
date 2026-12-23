import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import {Linking} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import type {Action} from '../components/ui/dialog-store';
import type {Translate} from '../i18n/copy';
import {PermissionError} from './permission-error';

const cameraDenied='Permite el acceso a la cámara en los ajustes del dispositivo.';

/** Asks for permission to add photos. Granea never requests access to read the gallery. */
export async function requireGallery(){
 const {granted}=await MediaLibrary.requestPermissionsAsync(true,['photo']);
 if(!granted)throw new PermissionError('Permite que Granea guarde fotos en los ajustes del dispositivo.');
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
