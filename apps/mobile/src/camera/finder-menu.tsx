import {useState} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {Heart} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Button,Control,Group,IconButton,ToggleRow,Txt} from '../components/ui/ui';
import {PushControl} from '../film/film-controls';
import {stockHalation} from '../film/stocks';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {cameraFilm,filmGrain,type CameraLook,type CameraPreferences} from './analog-camera';
import {loadedFilm,loadFilm,stocks,type Stock} from './film';

const tones:Partial<Record<Stock,string>>={
 'Sol 100':'Cálido','Cine 800':'Cine frío','Plata 320':'Blanco y negro',
 'Digi 2003':'Digital frío','Digi 2007':'Digital vivo',
};

type Props={prefs:CameraPreferences;look:CameraLook;change:(patch:Partial<CameraPreferences>)=>void};

export function CameraEffects({prefs,look,change}:Props){
 const t=useTranslation();
 const label=(id:Stock)=>t(tones[id]??id);
 const {film='Original',favoriteFilms=[]}=prefs;
 // Keep the order stable while a heart changes under the finger.
 const [order]=useState(()=>[film,...favoriteFilms.filter(id=>id!==film),...stocks.filter(id=>id!==film&&!favoriteFilms.includes(id))]);
 const favorite=favoriteFilms.includes(film);
 const loaded=loadedFilm(prefs);
 const stock=cameraFilm(look);
 const glow=stock?stockHalation(stock.film):0;
 const grain=filmGrain(look);
 return <>
  <Button secondary onPress={()=>change({...loadFilm('Original'),light:undefined,grain:undefined,fish:false})}>{t('Restablecer valores')}</Button>
  <Txt>{t('Tonos de color')}</Txt>
  <View style={styles.line}>
   <IconButton icon={Heart} fill={favorite} color={favorite?C.amber:C.muted} label={t(favorite?'Quitar de favoritas':'Añadir a favoritas')+' · '+label(film)}
    onPress={()=>change({favoriteFilms:favorite?favoriteFilms.filter(id=>id!==film):[...favoriteFilms,film]})}/>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
    {order.map(id=><Press key={id} accessibilityRole="button" accessibilityLabel={label(id)} accessibilityState={{selected:film===id}}
     haptic="tick" style={[styles.stock,film===id&&styles.selected]} onPress={()=>{if(id!==film)change(loadFilm(id));}}>
     {favoriteFilms.includes(id)&&<Heart size={12} color={C.amber} fill={C.amber}/>}
     <Txt size={14} color={film===id?C.amber:C.ink}>{label(id)}</Txt>
    </Press>)}
   </ScrollView>
  </View>
  <Group><ToggleRow title={t('Ojo de pez')} value={!!prefs.fish} onChange={fish=>change({fish})} divider={false}/></Group>
  <Control name={t('Grano')} min={0} max={100} value={prefs.grain??grain} resetValue={grain} onChange={value=>change({grain:value===grain?undefined:value})}/>
  <Control name={t('Resplandor')} min={0} max={100} resetValue={glow} value={prefs.halation??glow} onChange={value=>change({halation:value===glow?undefined:value})}/>
  {loaded&&<PushControl {...loaded} onChange={push=>change({push:push||undefined})}/>}
 </>;
}

const styles=StyleSheet.create({
 line:{flexDirection:'row',alignItems:'center',gap:5},
 strip:{alignItems:'center',gap:6},
 stock:{height:44,paddingHorizontal:12,borderRadius:10,backgroundColor:C.raised,alignItems:'center',flexDirection:'row',gap:5,borderWidth:1,borderColor:C.line},
 selected:{borderColor:C.amber},
});
