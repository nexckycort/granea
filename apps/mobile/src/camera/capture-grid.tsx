import {useFocusEffect} from 'expo-router';
import {useCallback} from 'react';
import {BackHandler,FlatList,View,useWindowDimensions} from 'react-native';
import {Header,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {LibraryPhoto} from '../library/library-photo';
import {photoKey} from '../library/photo-cells';
import type {Photo} from '../editor/model';

export function CaptureGrid({photos,back,press}:{photos:Photo[];back:()=>void;press:(photo:Photo)=>void}){
 const t=useTranslation();
 useFocusEffect(useCallback(()=>{
  const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
  return ()=>sub.remove();
 },[back]));
 const width=Math.floor((useWindowDimensions().width-24)/3);
 return <View style={s.screen}>
  <Header title={t('Fotos tomadas')} back={back}/>
  <FlatList data={photos} numColumns={3} keyExtractor={photoKey}
   initialNumToRender={12} windowSize={5} contentContainerStyle={{paddingHorizontal:8,gap:4}} columnWrapperStyle={{gap:4}}
   renderItem={({item,index})=><LibraryPhoto label={t('Captura {count}',{count:index+1})} photo={item} index={index} width={width} selecting={false} checked={false}
    press={press}/>}/>
 </View>;
}
