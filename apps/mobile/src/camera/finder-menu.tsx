import {useState,type ReactNode} from 'react';
import {ScrollView,StyleSheet,View} from 'react-native';
import {ChevronDown,ChevronUp,Heart} from 'lucide-react-native';
import {Press} from '../components/ui/press';
import {Chips,Control,IconButton,Segments,Txt} from '../components/ui/ui';
import {FilmControls} from '../film/film-controls';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {kits,loadKit} from './kits';
import {cameras,filmGrain,type CameraLook,type CameraPreferences,type CaptureFormat} from './analog-camera';
import {formatLabel,isScreenFormat} from './capture-format';
import {filmName,loadedFilm,loadFilm,stocks} from './film';
import {finders} from './finder';

type Panel='Película'|'Cámaras analógicas'|'Formato';
type Props={prefs:CameraPreferences;look:CameraLook;profile:typeof cameras[number];formats:CaptureFormat[];change:(patch:Partial<CameraPreferences>)=>void;children:ReactNode};

function Films({prefs,look,change}:Pick<Props,'prefs'|'look'|'change'>){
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

export function FinderMenu({prefs,look,profile,formats,change,children}:Props){
 const t=useTranslation();
 const [panel,setPanel]=useState<Panel>();
 const {accent}=finders[profile.id];
 const shown=look.crop??profile.crop;
 function tab(id:Panel,name:string){
  const open=panel===id,Icon=open?ChevronUp:ChevronDown;
  return <Press accessibilityRole="button" accessibilityLabel={t(id)} accessibilityValue={{text:name}} accessibilityState={{expanded:open}}
   style={[styles.tab,id==='Formato'?styles.format:null]} haptic="tick" onPress={()=>setPanel(open?undefined:id)}>
   <Txt size={13} weight="600" lines={1} style={{flexShrink:1}} color={open?accent:C.ink}>{name}</Txt>
   <Icon size={14} color={open?accent:C.muted}/>
  </Press>;
 }
 return <View style={styles.menu}>
  <View style={styles.line}>
   {tab('Cámaras analógicas',t(profile.name))}
   {tab('Película',filmName(prefs,t))}
   {tab('Formato',isScreenFormat(shown)?t(formatLabel(shown)):shown)}
  </View>
  {prefs.roll&&<Txt size={12} color={accent} style={{textAlign:'center'}}>{prefs.roll.used} / {prefs.roll.size}</Txt>}
  {panel&&<View style={styles.panel}>
   {panel==='Cámaras analógicas'?children:panel==='Película'?<Films prefs={prefs} look={look} change={change}/>:
    <Chips items={['Del perfil',...formats.map(formatLabel)]} value={prefs.format?formatLabel(prefs.format):'Del perfil'}
     onChange={label=>{change({format:formats.find(format=>formatLabel(format)===label)});setPanel(undefined);}}/>}
  </View>}
 </View>;
}

const styles=StyleSheet.create({
 menu:{paddingHorizontal:8},
 line:{flexDirection:'row',alignItems:'center',gap:5},
 tab:{flex:1,height:44,borderRadius:22,backgroundColor:C.surface,flexDirection:'row',justifyContent:'center',alignItems:'center',gap:4,paddingHorizontal:8},
 format:{flex:.65},
 panel:{marginTop:5,borderRadius:16,backgroundColor:'#181715F7',padding:10,gap:4},
 strip:{alignItems:'center',gap:6},
 kit:{padding:12,gap:3,borderRadius:10,backgroundColor:C.raised,borderWidth:1,borderColor:C.line},
 stock:{height:44,paddingHorizontal:12,borderRadius:10,backgroundColor:C.raised,alignItems:'center',flexDirection:'row',gap:5,borderWidth:1,borderColor:C.line},
 selected:{borderColor:C.amber},
});
