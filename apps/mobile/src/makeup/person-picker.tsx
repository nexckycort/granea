import {memo} from 'react';
import {FlatList,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Canvas,Group,Image as SkiaImage,rrect,rect} from '@shopify/react-native-skia';
import {useEditing} from '../editor/editing-provider';
import {useTranslation} from '../i18n/language-provider';
import {useSharedImage} from '../lib/image-cache';
import {C} from '../theme/theme';
import {Txt} from '../components/ui/ui';
import type {Face} from './face';
import {personIndex,portraitFrame} from './people';
import {usePeople} from './use-people';

const portrait=44;
const circle=rrect(rect(0,0,portrait,portrait),portrait/2,portrait/2);
const styles=StyleSheet.create({
 list:{flexGrow:0,flexShrink:0},
 row:{gap:8,paddingVertical:6},
 ring:{padding:2,borderWidth:2,borderRadius:(portrait+8)/2},
 portrait:{width:portrait,height:portrait,borderRadius:portrait/2,backgroundColor:C.raised},
 canvas:{width:portrait,height:portrait},
});

const Person=memo(function Person({uri,face,index,selected,onSelect}:{uri:string;face:Face;index:number;selected:boolean;onSelect:(face:Face)=>void}){
 const t=useTranslation();
 const image=useSharedImage(uri);
 return <Press accessibilityRole="button" accessibilityLabel={t('Persona {number}',{number:index+1})} accessibilityState={{selected}}
  onPress={()=>onSelect(face)} style={[styles.ring,{borderColor:selected?C.sand:'transparent'}]}>
  <View style={styles.portrait}>
   {image&&<Canvas style={styles.canvas} pointerEvents="none"><Group clip={circle}>
    <SkiaImage image={image} fit="fill" {...portraitFrame(face,image.width(),image.height(),portrait)}/>
   </Group></Canvas>}
  </View>
 </Press>;
});

/** Chooses who wears the makeup when the open photo shows several people. */
export function PersonPicker({face,select}:{face:Face;select:(face:Face)=>void}){
 const t=useTranslation();
 const {active}=useEditing();
 const people=usePeople(active?.preview);
 if(people==='failed')return <Txt size={12} color={C.muted}>{t('No se pudo buscar a otras personas en esta foto.')}</Txt>;
 if(!active?.face||!people||people.length<2)return null;
 const {preview}=active;
 const selected=personIndex(people,face);
 return <FlatList horizontal data={people} extraData={selected} keyExtractor={(_,index)=>String(index)}
  accessibilityLabel={t('Elegir persona')} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
  style={styles.list} contentContainerStyle={styles.row}
  renderItem={({item,index})=><Person uri={preview} face={item} index={index} selected={index===selected} onSelect={select}/>}/>;
}
