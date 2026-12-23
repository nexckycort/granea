import {useMemo} from 'react';
import {FlatList,StyleSheet,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Txt,s} from '../components/ui/ui';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {captureDate} from '../library/capture-date';
import {Thumbnail} from '../library/thumbnail';
import {C} from '../theme/theme';
import type {Category,Memory} from './groups';

const capital=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1);

/** One card per month, year or roll, with its newest photo as the cover. */
export function GroupStrip({groups,category,selected,select}:{groups:Memory[];category:Category;selected:string;select:(id:string)=>void}){
 const t=useTranslation();
 const language=useLanguage();
 const format=useMemo(()=>({
  month:new Intl.DateTimeFormat(language,{month:'long'}),
  date:new Intl.DateTimeFormat(language,{month:'short',year:'numeric'}),
 }),[language]);
 return <FlatList horizontal key={category} data={groups} extraData={selected} keyExtractor={group=>group.id} showsHorizontalScrollIndicator={false}
  style={styles.strip} contentContainerStyle={styles.content} initialNumToRender={5} windowSize={3}
  renderItem={({item:{id,photos},index})=>{
   const [cover]=photos;
   if(!cover)return null;
   const active=id===selected;
   const date=captureDate(cover),year=String(new Date(date).getFullYear());
   const count=t(photos.length===1?'{count} foto':'{count} fotos',{count:photos.length});
   const [title,...details]=category==='Tu año'?[year,count]
    :category==='Rollos'?[t('Rollo {number}',{number:groups.length-index}),format.date.format(date),count]
    :[capital(format.month.format(date)),year,count];
   return <Press accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={[title,...details].join(', ')}
    haptic="tick" onPress={()=>select(id)} style={[styles.card,active&&styles.active]}>
    <Thumbnail photo={cover} resizeMode="cover" style={styles.cover}/>
    <View style={styles.label}>
     <Txt lines={1} size={14} weight="600" color={active?C.amber:C.ink}>{title}</Txt>
     <Txt lines={1} size={12} color={C.muted} style={s.tabular}>{details.join(' · ')}</Txt>
    </View>
   </Press>;
  }}/>;
}

const styles=StyleSheet.create({
 strip:{flexGrow:0},
 content:{paddingHorizontal:18,gap:8},
 card:{flexDirection:'row',alignItems:'center',gap:10,padding:5,paddingRight:14,borderRadius:12,borderWidth:1,borderColor:C.surface,backgroundColor:C.surface},
 active:{borderColor:C.amber},
 cover:{width:42,height:42,borderRadius:7,backgroundColor:C.raised},
 label:{gap:2},
});
