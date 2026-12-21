import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {Check,Crop,Layers,Smile,Sparkles,X} from 'lucide-react-native';
import {C} from '../theme/theme';
import {categories,type Panel} from './editor-categories';
import {useTranslation} from '../i18n/language-provider';
import {Group,IconButton,Row,Sheet,Title} from '../components/ui/ui';

const labels=['Estilos','Luz','Color','Película','Más'];
const tools=[Sparkles,Smile,Layers,Crop];
export function EditorNav({current,open}:{current:string;open:(panel:Panel)=>void}){
 const t=useTranslation();
 const [more,setMore]=useState(false);
 const active=Math.min(4,categories.findIndex(item=>item.name===current));
 return <>
  <View style={{flexDirection:'row',borderTopWidth:1,borderColor:C.line,paddingHorizontal:6}}>
   {labels.map((label,i)=><Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:active===i}}
    style={{flex:1,alignItems:'center',justifyContent:'center',minHeight:58}}
    onPress={()=>i===4?setMore(true):open(categories[i].panels[0])}>
    <Text adjustsFontSizeToFit numberOfLines={1} style={{fontFamily:'InstrumentSerif_400Regular_Italic',fontSize:21,color:active===i?C.amber:C.paper}}>{t(label)}</Text>
    {active===i?<View style={{position:'absolute',bottom:5,width:25,height:2,backgroundColor:C.amber}}/>:null}
   </Pressable>)}
  </View>
  <Sheet visible={more} title={t('Más')} onClose={()=>setMore(false)}>
   <Group>{categories.slice(4).map((item,i)=><Row key={item.name} title={t(item.name)} icon={tools[i]} onPress={()=>{setMore(false);open(item.panels[0]);}}/>)}</Group>
  </Sheet>
 </>;
}

export function PanelTitle({title,cancel,commit}:{title:string;cancel:()=>void;commit:()=>void}){
 const t=useTranslation();
 return <View style={{minHeight:60,flexDirection:'row',alignItems:'center',gap:4}}>
  <Title size={40} style={{flex:1}}>{title}</Title>
  <IconButton icon={X} label={t('Cancelar ajustes')} color={C.muted} onPress={cancel}/>
  <IconButton icon={Check} label={t('Aplicar ajustes')} onPress={commit}/>
 </View>;
}
