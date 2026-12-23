import {useMemo} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {Folder,FolderOpen} from 'lucide-react-native';
import {Thumbnail} from './thumbnail';
import {Appear} from '../components/ui/appear';
import {Press} from '../components/ui/press';
import {Button,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import type {Photo} from '../editor/model';
import type {Library} from './storage';

export function AlbumList({db,width,open,create}:{db:Library;width:number;open:(id:string)=>void;create:()=>void}){
 const t=useTranslation();
 const summaries=useMemo(()=>{
  const result=new Map<string,{cover:Photo;count:number}>();
  for(const photo of db.photos){
   if(photo.albumId===undefined)continue;
   const summary=result.get(photo.albumId);
   if(summary)summary.count++;
   else result.set(photo.albumId,{cover:photo,count:1});
  }
  return result;
 },[db.photos]);
 if(!db.albums.length)return <Appear rise={10} style={styles.empty}>
  <FolderOpen size={52} strokeWidth={1.2} color={C.faint}/>
  <Txt color={C.olive} style={{textAlign:'center',lineHeight:22}}>{t('Organiza tus fotografías en álbumes.')}</Txt>
  <Button secondary onPress={create}>{t('Crear álbum')}</Button>
 </Appear>;
 const size=(width-28-12)/2;
 return <ScrollView contentContainerStyle={styles.albums}>{db.albums.map(album=>{
  const summary=summaries.get(album.id),count=summary?.count??0;
  return <Press key={album.id} accessibilityRole="button" onPress={()=>open(album.id)} style={{width:size}}>
   <View style={[styles.cover,{height:size*1.1}]}>{summary?<Thumbnail photo={summary.cover} style={StyleSheet.absoluteFill}/>:<Folder size={34} strokeWidth={1.2} color={C.sandDark}/>}</View>
   <Txt weight="600" color={C.black} lines={1} style={{paddingTop:8}}>{album.name}</Txt>
   <Txt size={12} color={C.olive} style={{paddingTop:2,fontVariant:['tabular-nums']}}>{t(count===1?'{count} foto':'{count} fotos',{count})}</Txt>
  </Press>;
 })}</ScrollView>;
}

const styles=StyleSheet.create({
 empty:{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:36,gap:12},
 albums:{flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:20,paddingHorizontal:14,paddingBottom:24},
 cover:{backgroundColor:C.sand,alignItems:'center',justifyContent:'center',overflow:'hidden'},
});
