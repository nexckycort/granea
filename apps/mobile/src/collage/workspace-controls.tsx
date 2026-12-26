import {useRef,useState} from 'react';
import {TextInput,ScrollView} from 'react-native';
import {Press} from '../components/ui/press';
import {Button,Sheet,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {ui} from './workspace-style';
import type {changePage} from './composition';
export function Caption({initial,close,save}:{initial?:string;close:()=>void;save:(value:string)=>void}){
 const [value,set]=useState(initial??'');
 return <Sheet visible title="Texto" onClose={close}>
  <TextInput autoFocus maxLength={100} value={value} onChangeText={set} style={{color:C.ink,padding:16,fontSize:18}}/>
  <Button disabled={!value.trim()} onPress={()=>save(value.trim())}>Listo</Button>
 </Sheet>;
}
export function Action({label,run}:{label:string;run:()=>void}){
 const t=useTranslation();
 return <Press accessibilityRole="button" onPress={run} style={ui.action}><Txt size={13}>{t(label)}</Txt></Press>;
}
export function PageMenu({page,pages,visible,menu,pagesAction,actions}:{
 page:number;pages:number;visible:boolean;menu:(show:boolean)=>void;
 pagesAction:(action:Parameters<typeof changePage>[2])=>void;
 actions:{label:string;run:()=>void}[];
}){
 const t=useTranslation();
 const pending=useRef<(()=>void)|undefined>(undefined);
 function close(run?:()=>void){
  pending.current=run;
  menu(false);
 }
 return <Sheet visible={visible} title={t('{current} de {total}',{current:page+1,total:pages})} onClose={()=>close()}
  onDismiss={()=>{const run=pending.current;pending.current=undefined;run?.();}}>
  <ScrollView contentContainerStyle={{gap:8}}>
   {actions.map(({label,run})=><Action key={label} label={label} run={()=>close(run)}/>)}
   {pages<1000&&<Action label="Duplicar" run={()=>close(()=>pagesAction('copy'))}/>}
   {page>0&&<Action label="Mover a la izquierda" run={()=>close(()=>pagesAction('left'))}/>}
   {page<pages-1&&<Action label="Mover a la derecha" run={()=>close(()=>pagesAction('right'))}/>}
   {pages>1&&<Action label="Eliminar" run={()=>close(()=>pagesAction('remove'))}/>}
  </ScrollView>
 </Sheet>;
}
