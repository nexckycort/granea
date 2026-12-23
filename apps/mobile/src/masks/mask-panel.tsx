import {useState,type ReactNode} from 'react';
import {ActivityIndicator,ScrollView,StyleSheet,View} from 'react-native';
import {ArrowLeft,ArrowRight,Brush,CircleDashed,Cloud,Contrast,Copy,Eye,EyeOff,Highlighter,Image,Pencil,Plus,ScanLine,Target,Trash2,UserRound,X,type LucideIcon} from 'lucide-react-native';
import {NameSheet} from '../components/name-sheet';
import {Button,Chips,Control,Group,IconButton,Row,Segments,Txt} from '../components/ui/ui';
import {uid} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {defaultSoft,duplicateMask,isShape,maskLabels,maskLimit,maxNameLength,moveMask,removeMask,shapeKinds,shiftRange,softRange,type FoundKind,type LocalMask,type RasterArea,type ShapeArea,type ShapeKind,type toneKeys} from './mask-model';
import type {Masks} from './use-masks';

const finders:{kind:FoundKind;icon:LucideIcon}[]=[{kind:'Sujeto',icon:UserRound},{kind:'Cielo',icon:Cloud},{kind:'Fondo',icon:Image}];
const drawn:{kind:ShapeKind|'Pintada';name:string;icon:LucideIcon}[]=[
 {kind:'Pintada',name:'Pintar a mano',icon:Brush},{kind:'Radial',name:'Radial',icon:Target},
 {kind:'Degradado',name:'Degradado',icon:ScanLine},{kind:'Pincel',name:'Pincel circular',icon:CircleDashed},
];
const tones:{key:typeof toneKeys[number];name:string}[]=[
 {key:'exposure',name:'Exposición'},{key:'contrast',name:'Contraste'},{key:'highlights',name:'Altas luces'},
 {key:'shadows',name:'Sombras'},{key:'temperature',name:'Temperatura'},{key:'saturation',name:'Saturación'},
];
const searching:Record<FoundKind,string>={Sujeto:'Buscando el sujeto…',Fondo:'Buscando el sujeto…',Cielo:'Buscando el cielo…'};
const missing:Record<FoundKind,string>={
 Sujeto:'No se encontró un sujeto en esta foto. Puedes pintarlo a mano o usar una máscara radial.',
 Fondo:'No se encontró un sujeto que separar del fondo. Puedes pintar la zona a mano o usar una máscara radial.',
 Cielo:'No se encontró cielo en esta foto. Puedes pintarlo a mano o usar una máscara radial.',
};
const unreadable='No se pudo analizar la foto. Puedes pintar la zona a mano o usar una máscara radial.';

export function MaskPanel({masks}:{masks:Masks}){
 const t=useTranslation();
 const {masks:list,selected,session,detection,dispatch}=masks;
 const adding=session.adding||!list.length,full=list.length>=maskLimit;
 const labels=maskLabels(list,t);
 const label=labels[list.findIndex(mask=>mask.id===selected?.id)]??'';
 if(detection.kind==='running')return <Notice busy text={t(searching[detection.target])}>
  <Button secondary icon={X} onPress={masks.cancel}>{t('Cancelar')}</Button>
 </Notice>;
 const problem=detection.kind==='empty'?missing[detection.target]:detection.kind==='failed'?unreadable:undefined;
 if(problem)return <Notice text={t(problem)}>
  <Button icon={Brush} onPress={()=>masks.add('Pintada')}>{t('Pintar a mano')}</Button>
  <Button secondary icon={Target} onPress={()=>masks.add('Radial')}>{t('Usar radial')}</Button>
  <Button secondary onPress={masks.cancel}>{t('Volver')}</Button>
 </Notice>;
 return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
  {list.length>0&&<View style={styles.row}>
   <View style={styles.grow}><Chips items={labels} value={session.adding?'':label} onChange={next=>dispatch({type:'select',id:list[labels.indexOf(next)].id})}/></View>
   <IconButton icon={session.adding?X:Plus} label={t(session.adding?'Cerrar':'Añadir máscara')} disabled={full&&!session.adding} onPress={()=>dispatch({type:'adding',open:!session.adding})}/>
  </View>}
  {full&&<Txt size={12} color={C.muted}>{t('Límite de {count} máscaras por foto.',{count:maskLimit})}</Txt>}
  {adding?<Group>
   {finders.map(({kind,icon})=><Row key={kind} title={t(kind)} subtitle={t('Selección automática en tu dispositivo')} icon={icon} onPress={()=>masks.find(kind)}/>)}
   {drawn.map(({kind,name,icon})=><Row key={kind} title={t(name)} icon={icon} onPress={()=>masks.add(kind)}/>)}
  </Group>:selected?<MaskSettings key={selected.id} mask={selected} label={label} full={full} masks={masks} doubtful={detection.kind==='doubtful'&&detection.target===selected.area.kind}/>:null}
 </ScrollView>;
}

function Notice({text,busy,children}:{text:string;busy?:boolean;children:ReactNode}){
 return <ScrollView contentContainerStyle={styles.notice}>
  {busy&&<ActivityIndicator color={C.amber}/>}
  <View accessible accessibilityLiveRegion="polite"><Txt size={14}>{text}</Txt></View>
  {children}
 </ScrollView>;
}

function MaskSettings({mask,label,full,masks,doubtful}:{mask:LocalMask;label:string;full:boolean;masks:Masks;doubtful:boolean}){
 const t=useTranslation();
 const [naming,setNaming]=useState(false);
 const {id,area,enabled,invert}=mask;
 const {masks:list,session,change,patch,dispatch}=masks;
 const index=list.indexOf(mask);
 return <>
  <View style={styles.actions}>
   <IconButton icon={enabled?Eye:EyeOff} label={t(enabled?'Desactivar máscara':'Activar máscara')} onPress={()=>patch({enabled:!enabled})}/>
   <IconButton icon={Highlighter} label={t(session.overlay?'Ocultar la zona':'Mostrar la zona')} color={session.overlay&&enabled?C.amber:C.ink} disabled={!enabled} onPress={()=>dispatch({type:'overlay',visible:!session.overlay})}/>
   <IconButton icon={Contrast} label={t(invert?'Deshacer inversión de máscara':'Invertir máscara')} color={invert?C.amber:C.ink} onPress={()=>patch({invert:!invert})}/>
   <IconButton icon={Pencil} label={t('Cambiar nombre')} onPress={()=>setNaming(true)}/>
   <IconButton icon={Copy} label={t('Duplicar máscara')} disabled={full} onPress={()=>{
    const copy=uid();
    change(items=>duplicateMask(items,id,copy));
    dispatch({type:'select',id:copy});
   }}/>
   {list.length>1&&<>
    <IconButton icon={ArrowLeft} label={t('Aplicar antes')} disabled={index===0} onPress={()=>change(items=>moveMask(items,id,-1))}/>
    <IconButton icon={ArrowRight} label={t('Aplicar después')} disabled={index===list.length-1} onPress={()=>change(items=>moveMask(items,id,1))}/>
   </>}
   <IconButton icon={Trash2} label={t('Eliminar máscara')} onPress={()=>change(items=>removeMask(items,id))}/>
  </View>
  {doubtful&&<View accessible accessibilityLiveRegion="polite"><Txt size={12} color={C.sand}>{t('La selección es dudosa. Revísala y corrígela con Añadir y Quitar.')}</Txt></View>}
  {isShape(area)?<ShapeSettings area={area} onChange={next=>patch({area:next})}/>:<AreaSettings area={area} masks={masks}/>}
  {tones.map(({key,name})=><Control key={key} name={t(name)} value={mask[key]} onChange={value=>{patch({[key]:value});dispatch({type:'tone'});}}/>)}
  {naming&&<NameSheet title={t('Cambiar nombre')} placeholder={label} onClose={()=>setNaming(false)}
   onSave={name=>{patch({name:name.slice(0,maxNameLength)});setNaming(false);}}/>}
 </>;
}

function ShapeSettings({area,onChange}:{area:ShapeArea;onChange:(area:ShapeArea)=>void}){
 const t=useTranslation();
 return <>
  <Chips items={shapeKinds} value={area.kind} onChange={kind=>onChange({...area,kind})}/>
  <Txt size={12} color={C.muted}>{t('Toca la foto para mover la máscara.')}</Txt>
  <Control name={t('Tamaño')} min={10} max={95} resetValue={35} value={area.radius*100} onChange={value=>onChange({...area,radius:value/100})}/>
 </>;
}

const brushes=['Ver','Añadir','Quitar'] as const;
const brushModes={Ver:'off',Añadir:'add',Quitar:'remove'} as const;
function AreaSettings({area,masks}:{area:RasterArea;masks:Masks}){
 const t=useTranslation();
 const {session:{brush,size},dispatch,patch}=masks;
 return <>
  <Segments items={brushes} value={brush==='off'?'Ver':brush==='add'?'Añadir':'Quitar'} onChange={next=>dispatch({type:'brush',brush:brushModes[next]})}/>
  {brush!=='off'&&<Control name={t('Tamaño del pincel')} min={2} max={30} resetValue={8} value={Math.round(size*100)} format={String} onChange={value=>dispatch({type:'size',size:value/100})}/>}
  <Control name={t('Suavidad del borde')} min={softRange[0]*10} max={softRange[1]*10} resetValue={defaultSoft*10} value={Math.round(area.soft*10)} format={String} onChange={value=>patch({area:{...area,soft:value/10}})}/>
  <Control name={t('Expandir o contraer')} min={shiftRange[0]*10} max={shiftRange[1]*10} value={Math.round(area.shift*10)} onChange={value=>patch({area:{...area,shift:value/10}})}/>
  {area.strokes.length>0&&<Button secondary onPress={()=>patch({area:{...area,strokes:[]}})}>{t(area.kind==='Pintada'?'Borrar lo pintado':'Borrar correcciones')}</Button>}
 </>;
}

const styles=StyleSheet.create({
 content:{gap:4,paddingBottom:12},
 notice:{gap:12,paddingVertical:12},
 row:{flexDirection:'row',alignItems:'center',gap:4},
 grow:{flex:1},
 actions:{flexDirection:'row',flexWrap:'wrap'},
});
