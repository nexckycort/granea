import {useMemo} from 'react';
import {FlatList,View,useWindowDimensions} from 'react-native';
import {Trash2} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Button,Sheet,Txt} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {captureDate} from '../library/capture-date';
import {Thumbnail} from '../library/thumbnail';
import {C} from '../theme/theme';

const columns=4,space=6;

/** Swaps or removes one photo of the review. The list is virtualized because a month can hold thousands. */
export function PhotoChooser({photos,choose,remove,close}:{photos:Photo[];choose:(photo:Photo)=>void;remove:()=>void;close:()=>void}){
 const t=useTranslation(),language=useLanguage();
 const {width,height}=useWindowDimensions();
 const date=useMemo(()=>new Intl.DateTimeFormat(language,{day:'numeric',month:'long'}),[language]);
 const side=Math.floor((width-40-space*(columns-1))/columns);
 return <Sheet visible title={t('Cambiar foto')} onClose={close}>
  <View style={{gap:14}}>
   <Button secondary icon={Trash2} onPress={remove}>{t('Quitar de la página')}</Button>
   {photos.length?<FlatList data={photos} numColumns={columns} keyExtractor={photo=>photo.id} style={{maxHeight:height*.5}}
    columnWrapperStyle={{gap:space}} contentContainerStyle={{gap:space}} initialNumToRender={24} windowSize={5}
    renderItem={({item})=><Press accessibilityRole="button" accessibilityLabel={item.name+', '+date.format(captureDate(item))} haptic="tap" onPress={()=>choose(item)}
     style={{width:side,height:side,borderRadius:6,overflow:'hidden',backgroundColor:C.raised}}>
     <Thumbnail photo={item} resizeMode="cover" style={{width:side,height:side}}/>
    </Press>}/>
   :<Txt size={14} color={C.muted}>{t('No hay más fotos para esta página.')}</Txt>}
  </View>
 </Sheet>;
}
