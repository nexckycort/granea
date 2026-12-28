import {useState} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {Heart} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Control,IconButton,Segments,Txt} from '../components/ui/ui';
import {FilmControls} from '../film/film-controls';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {kits,loadKit} from './kits';
import {cameras,filmGrain,type CameraLook,type CameraPreferences} from './analog-camera';
import {loadedFilm,loadFilm,stocks} from './film';
import {finders} from './finder';

type Props={prefs:CameraPreferences;look:CameraLook;change:(patch:Partial<CameraPreferences>)=>void};

export function FilmSettings({prefs,look,change}:Props){
 const t=useTranslation();
 const [mode,setMode]=useState('Películas');
 const {film='Original',favoriteFilms=[]}=prefs;
 // Keep the order stable while a heart changes under the finger.
 const [order]=useState(()=>[film,...favoriteFilms.filter(id=>id!==film),...stocks.filter(id=>id!==film&&!favoriteFilms.includes(id))]);
 const favorite=favoriteFilms.includes(film);
 const loaded=loadedFilm(prefs);
 const grain=filmGrain(look);
 return <>
  <Segments items={['Películas','Kits']} value={mode} onChange={setMode} underline/>
  {mode==='Kits'?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
   {kits.map(kit=>{
    const selected=prefs.profile===kit.profile&&film===kit.film;
    return <Press key={kit.name} accessibilityRole="button" accessibilityLabel={t(kit.name)+" · "+t(kit.film)} accessibilityState={{selected}} haptic="tick"
     style={[styles.kit,selected&&styles.selected]} onPress={()=>change(loadKit(kit))}>
     <Txt weight="600" color={finders[kit.profile].accent}>{t(kit.name)}</Txt>
     <Txt size={12}>{t(cameras.find(camera=>camera.id===kit.profile)?.name??'')}</Txt>
     <Txt size={12} color={C.sand}>{t(kit.film)}</Txt>
    </Press>;
   })}
  </ScrollView>:<>
  <View style={styles.line}>
   <IconButton icon={Heart} fill={favorite} color={favorite?C.amber:C.muted} label={t(favorite?'Quitar de favoritas':'Añadir a favoritas')+' · '+t(film)}
    onPress={()=>change({favoriteFilms:favorite?favoriteFilms.filter(id=>id!==film):[...favoriteFilms,film]})}/>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
    {order.map(id=><Press key={id} accessibilityRole="button" accessibilityLabel={t(id)} accessibilityState={{selected:film===id}}
     haptic="tick" style={[styles.stock,film===id&&styles.selected]} onPress={()=>{if(id!==film)change(loadFilm(id));}}>
     {favoriteFilms.includes(id)&&<Heart size={12} color={C.amber} fill={C.amber}/>}
     <Txt size={14} color={film===id?C.amber:C.ink}>{t(id)}</Txt>
    </Press>)}
   </ScrollView>
  </View>
  <Control name={t('Grano')} min={0} max={100} value={prefs.grain??grain} resetValue={grain} onChange={value=>change({grain:value===grain?undefined:value})}/>
  {loaded&&<FilmControls {...loaded} onChange={change}/>}
  </>}
 </>;
}

const styles=StyleSheet.create({
 line:{flexDirection:'row',alignItems:'center',gap:5},
 strip:{alignItems:'center',gap:6},
 kit:{padding:12,gap:3,borderRadius:10,backgroundColor:C.raised,borderWidth:1,borderColor:C.line},
 stock:{height:44,paddingHorizontal:12,borderRadius:10,backgroundColor:C.raised,alignItems:'center',flexDirection:'row',gap:5,borderWidth:1,borderColor:C.line},
 selected:{borderColor:C.amber},
});
