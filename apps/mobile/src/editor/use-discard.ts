import {useEffect,useRef} from 'react';
import {haptic} from '../components/ui/haptics';
import {showToast} from '../components/ui/toast';
import {useTranslation} from '../i18n/language-provider';

/** Offers to bring back the changes a canceled panel threw away, until something else changes the photo. */
export function useDiscard(){
 const t=useTranslation();
 const dismiss=useRef<(()=>void)|undefined>(undefined);
 const forget=()=>{dismiss.current?.();dismiss.current=undefined;};
 useEffect(()=>()=>dismiss.current?.(),[]);
 function offer(restore:()=>void){
  haptic('warn');
  dismiss.current=showToast(t('Cambios descartados'),{text:t('Deshacer'),onPress:restore});
 }
 return {offer,forget};
}
