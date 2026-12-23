import {View} from 'react-native';
import {Button,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {showCameraDenied} from '../lib/permissions';

/**
 * Shown before the system asks for the camera. App Review (5.1.1) rejects a button that asks people
 * to allow access, so the text gives the reason and the button only continues.
 */
export function CameraPermission({reason,request}:{reason:string;request:()=>Promise<boolean>}){
 const t=useTranslation();
 return <View style={{gap:12}}>
  <Txt style={{textAlign:'center',lineHeight:21}}>{reason}</Txt>
  <Button onPress={()=>void request().then(granted=>{
   if(!granted)showCameraDenied(t);
  })}>{t('Continuar')}</Button>
 </View>;
}
