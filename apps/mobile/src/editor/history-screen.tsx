import {depthOf} from '../lens/depth';
import {memo,useCallback,useState} from 'react';
import {FlatList,StyleSheet,View,type ListRenderItem} from 'react-native';
import {Press} from '../components/ui/press';
import {Check} from 'lucide-react-native';
import {PhotoRender} from '../render/engine';
import {historyLabel} from '../i18n/copy';
import {useTranslation} from '../i18n/language-provider';
import type {Photo,Step} from './model';
import {C} from '../theme/theme';
import {Button,Header,Txt,s} from '../components/ui/ui';

type RowProps={photo:Photo;step:Step;index:number;selected:boolean;onSelect:(index:number)=>void};

const HistoryRow=memo(function HistoryRow({photo,step,index,selected,onSelect}:RowProps){
 const t=useTranslation();
 return <Press accessibilityRole="button" accessibilityState={{selected}} onPress={()=>onSelect(index)} style={[styles.row,selected&&styles.selected]}>
  <View style={styles.thumbnail}><PhotoRender uri={photo.thumb??photo.preview} fallback={photo.preview} face={photo.face} depth={depthOf(photo)} edit={step.edit} width={46} height={56} sourceW={photo.width} sourceH={photo.height}/></View>
  <View style={styles.text}><Txt>{index===0?t('Estado actual'):historyLabel(step.name,t)}</Txt><Txt color={C.muted} size={12}>{new Date(step.time).toLocaleString()}</Txt></View>
  {selected&&<Check size={18} color={C.sand}/>}
 </Press>;
});

/** Lists edit history newest first. Rows are virtualized because a photo keeps up to 80 steps. */
export function HistoryScreen({photo,onBack,onRestore}:{photo:Photo;onBack:()=>void;onRestore:(step:Step)=>void}){
 const t=useTranslation();
 const [selected,setSelected]=useState(0);
 const steps=[...photo.history].reverse();
 const renderItem=useCallback<ListRenderItem<Step>>(({item,index})=>
  <HistoryRow photo={photo} step={item} index={index} selected={index===selected} onSelect={setSelected}/>,[photo,selected]);
 return <View style={s.screen}>
  <Header title={t('Historial de edición')} back={onBack}/>
  <FlatList data={steps} renderItem={renderItem} keyExtractor={(step,index)=>step.time+':'+index}
   contentContainerStyle={styles.list} initialNumToRender={10} windowSize={5} removeClippedSubviews/>
  <View style={styles.footer}><Button onPress={()=>{const step=steps[selected];if(step)onRestore(step);}}>{t('Restaurar a este punto')}</Button></View>
 </View>;
}

const styles=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',padding:10,backgroundColor:C.surface,borderRadius:8,gap:12},
 selected:{backgroundColor:C.raised},
 thumbnail:{borderRadius:5,overflow:'hidden'},
 text:{flex:1,gap:5},
 list:{padding:16,gap:6},
 footer:{padding:18},
});
