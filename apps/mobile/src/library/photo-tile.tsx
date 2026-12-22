import {useEffect,useRef,type ReactNode} from 'react';
import {Pressable,type ViewStyle} from 'react-native';
import {useTranslation} from '../i18n/language-provider';

export function PhotoTile({name,children,style,tap,edit,menu,checked}:{
 name:string;children:ReactNode;style?:ViewStyle;tap:()=>void;edit?:()=>void;menu?:()=>void;checked?:boolean;
}){
 const t=useTranslation();
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 function clear(){clearTimeout(timer.current);timer.current=undefined;}
 useEffect(()=>clear,[]);
 function press(){
  if(!edit){tap();return;}
  if(timer.current!==undefined){clear();edit();return;}
  timer.current=setTimeout(()=>{clear();tap();},270);
 }
 return <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:checked}}
  accessibilityHint={edit?t('Toca para seleccionar, toca dos veces para editar o mantén pulsado para ver opciones.'):undefined}
  accessibilityActions={edit?[{name:'edit',label:t('Editar')}]:undefined}
  onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='edit')edit?.();}}
  onPress={press} onLongPress={menu?()=>{clear();menu();}:undefined} style={style}>{children}</Pressable>;
}
