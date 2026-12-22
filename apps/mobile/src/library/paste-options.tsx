import {useState} from 'react';
import {ScrollView,View} from 'react-native';
import {Button,Sheet,Toggle,Txt} from '../components/ui/ui';
import {groupNames,type PasteGroup} from '../editor/selective-paste';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

export function PasteOptions({count,close,apply}:{count:number;close:()=>void;apply:(groups:PasteGroup[])=>void}){
 const t=useTranslation();
 const [groups,setGroups]=useState<PasteGroup[]>([]);
 return <Sheet visible title={t('Pegar ajustes')} onClose={close}>
  <Txt color={C.muted} size={14}>{t('Solo se reemplazan los grupos marcados, incluso si están en cero.')}</Txt>
  <ScrollView style={{marginVertical:12,flexShrink:1}}>
   {groupNames.map(name=><View key={name} style={{minHeight:50,flexDirection:'row',alignItems:'center',gap:10}}>
    <Txt style={{flex:1}}>{t(name)}</Txt>
    <Toggle label={t(name)} value={groups.includes(name)} onChange={on=>setGroups(old=>on?[...old,name]:old.filter(g=>g!==name))}/>
   </View>)}
  </ScrollView>
  <Button disabled={!groups.length} onPress={()=>apply(groups)}>{t(count===1?'Aplicar a una foto':'Aplicar a {count} fotos',{count})}</Button>
 </Sheet>;
}
