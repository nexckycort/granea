import {router} from 'expo-router';
import {Camera} from 'lucide-react-native';
import {useCallback,useMemo} from 'react';
import {FlatList,View,useWindowDimensions} from 'react-native';
import {isCapture} from '../camera/captured-photos';
import {EmptyState} from '../components/ui/empty-state';
import {Header,s} from '../components/ui/ui';
import {useEditing} from '../editor/editing-provider';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {LibraryPhoto} from '../library/library-photo';
import {photoKey} from '../library/photo-cells';
import type {Origin} from '../editor/flight';
import type {Photo} from '../editor/model';

export default function Captures(){
 const t=useTranslation();
 const {db}=useCatalog();
 const {openPhoto}=useEditing();
 const photos=useMemo(()=>db.photos.filter(isCapture),[db.photos]);
 const width=Math.floor((useWindowDimensions().width-24)/3);
 const press=useCallback((photo:Photo,from?:Origin)=>openPhoto(photo.id,undefined,from),[openPhoto]);
 return <View style={s.screen}>
  <Header title={t('Fotos tomadas')} back={()=>router.back()}/>
  {photos.length?<FlatList data={photos} numColumns={3} keyExtractor={photoKey}
   initialNumToRender={12} windowSize={5} contentContainerStyle={{paddingHorizontal:8,gap:4}} columnWrapperStyle={{gap:4}}
   renderItem={({item,index})=><LibraryPhoto label={t('Captura {count}',{count:index+1})} photo={item} index={index} width={width} selecting={false} checked={false}
    press={press}/>}/>:
   <EmptyState icon={Camera} title={t('Todavía no hay capturas')} text={t('Aquí aparecerán las fotos que tomes con Granea.')}/>}
 </View>;
}
