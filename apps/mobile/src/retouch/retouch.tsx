import {maximumPixels} from './raster';
import {useRef,useState} from 'react';
import {ActivityIndicator,Alert,Modal,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Crosshair,Eye,EyeOff,Redo2,Undo2,X} from 'lucide-react-native';
import {Button,Chips,Control,IconButton,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {adjustable,hairColors,hairNames,tools,type Point,type Stroke,type Tool} from './model';
import {Stage} from './stage';
import {useRetouch} from './use-retouch';

const hints:Record<Tool,string>={
 Corrector:'Toca una imperfección. La textura se toma de una zona limpia cercana.',
 Clonar:'Pinta para copiar desde el origen marcado.',
 Borrar:'Cubre el objeto completo, con su sombra, y pulsa Borrar.',
 Suavizar:'Pinta la piel. Los poros y los bordes se conservan.',
 Ojeras:'Pinta la zona oscura bajo cada ojo.',
 Dientes:'Pinta los dientes. Los labios y las encías quedan fuera.',
 Cabello:'Pinta el cabello. Los tonos distintos a él se respetan.',
};

/**
 * Full-screen retouching of a photo. `save` receives a new temporary file with every pixel of the
 * original size, and the screen closes when it resolves. The original file is only read.
 */
export function Retouch({photo,close,save}:{photo:Photo;close:()=>void;save:(uri:string)=>Promise<void>}){
 const t=useTranslation();
 const retouch=useRetouch(photo,error=>Alert.alert(t('No se pudo completar el retoque.'),error instanceof Error&&error.message?t(error.message):undefined));
 const {image,base,work,settings,adjust}=retouch;
 const [tool,setTool]=useState<Tool>('Corrector');
 const [before,setBefore]=useState(false);
 const [sizing,setSizing]=useState(false);
 const [pending,setPending]=useState<Stroke[]>([]);
 const [source,setSource]=useState<Point>();
 const [picking,setPicking]=useState(true);
 const [offset,setOffset]=useState<{dx:number;dy:number}>();
 // The offset is fixed by the first touch and needed when that same stroke ends.
 const stroke=useRef<{dx:number;dy:number}|undefined>(undefined);
 const busy=work!==null,current=settings[tool];
 const choosing=tool==='Clonar'&&picking;

 function select(next:Tool){
  if(busy||next===tool)return;
  retouch.leaveTool();
  setPending([]);setBefore(false);setSizing(false);setTool(next);
 }
 function start(point:Point){
  setSizing(false);
  if(tool!=='Clonar')return true;
  if(picking||!source){
   setSource(point);setOffset(undefined);setPicking(false);
   return false;
  }
  const next=offset??{dx:source.x-point.x,dy:source.y-point.y};
  setOffset(next);
  stroke.current=next;
  return next;
 }
 function finish(mark:Stroke){
  if(tool==='Borrar')setPending(marks=>[...marks,mark]);
  else void retouch.apply([mark],tool,stroke.current);
 }
 async function erase(){
  await retouch.apply(pending,'Borrar');
  setPending([]);
 }
 function saveCopy(){
  const confirm=()=>void retouch.save(save,close);
  if(photo.width*photo.height<=maximumPixels){confirm();return;}
  Alert.alert(t('Guardar copia'),t('La copia se reducirá a 36 MP. La foto original conservará su resolución.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Guardar copia'),onPress:confirm},
  ]);
 }
 function leave(){
  if(work==='saving')return;
  if(!retouch.changed&&!pending.length){close();return;}
  Alert.alert(t('¿Descartar el retoque?'),t('La foto original no ha cambiado.'),[
   {text:t('Seguir retocando'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 }
 const status=work==='saving'?t('Guardando a tamaño completo…'):work==='applying'?t('Aplicando…'):choosing?t('Toca la zona que quieres copiar.'):t(hints[tool]);
 return <Modal visible animationType="slide" onRequestClose={leave}>
  <SafeAreaView style={s.screen}>
   <View style={styles.bar}>
    <IconButton icon={X} label={t('Cerrar')} disabled={work==='saving'} onPress={leave}/>
    <View style={styles.row}>
     <IconButton icon={Undo2} label={t('Deshacer')} disabled={busy||!retouch.canUndo} onPress={()=>void retouch.undo()}/>
     <IconButton icon={Redo2} label={t('Rehacer')} disabled={busy||!retouch.canRedo} onPress={()=>void retouch.redo()}/>
     <IconButton icon={before?EyeOff:Eye} label={before?t('Ver retoque'):t('Ver original')} color={before?C.amber:C.ink} disabled={busy||!retouch.changed} onPress={()=>setBefore(!before)}/>
    </View>
    <Button style={styles.save} disabled={busy||!retouch.changed||pending.length>0} onPress={saveCopy}>{t('Guardar copia')}</Button>
   </View>
   <View style={styles.stage}>
    {image&&base?<Stage image={before?base:image} brush={current.size} label={t('Foto. Pinta con un dedo y amplía con dos.')}
     enabled={!busy&&!before} pending={pending} showBrush={sizing}
     source={tool==='Clonar'?source:undefined} clone={tool==='Clonar'?offset:undefined} onStart={start} onStroke={finish}/>
     :<View style={styles.empty}>{retouch.failed?<Txt color={C.muted}>{t('No se pudo abrir la foto para retocarla.')}</Txt>:<ActivityIndicator color={C.sand}/>}</View>}
    {before&&<View pointerEvents="none" style={styles.badge}><Txt size={12}>{t('Antes')}</Txt></View>}
   </View>
   <View style={styles.panel} pointerEvents={busy?'none':'auto'}>
    <View style={styles.status} accessibilityLiveRegion="polite">
     {busy&&image&&<ActivityIndicator size="small" color={C.amber}/>}
     <Txt size={13} color={C.muted} style={{flexShrink:1}}>{status}</Txt>
    </View>
    <Control name={t('Tamaño')} min={4} max={70} resetValue={14} value={current.size} format={value=>String(Math.round(value))}
     onChange={size=>{setSizing(true);adjust(tool,{size});}}/>
    {adjustable(tool)&&<Control name={t('Intensidad')} min={5} max={100} resetValue={60} value={current.amount} format={value=>Math.round(value)+' %'} onChange={amount=>adjust(tool,{amount})}/>}
    {tool==='Cabello'&&<>
     <Control name={t('Alcance del tono')} min={0} max={100} resetValue={50} value={current.reach} format={value=>Math.round(value)+' %'} onChange={reach=>adjust(tool,{reach})}/>
     <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors}>
      {hairNames.map(name=><Pressable key={name} accessibilityRole="button" accessibilityLabel={t(name)} accessibilityState={{selected:current.color===name}}
       onPress={()=>adjust(tool,{color:name})} style={[styles.color,{borderColor:current.color===name?C.amber:'transparent'}]}>
       <View style={[styles.swatch,{backgroundColor:hairColors[name]}]}/>
      </Pressable>)}
     </ScrollView>
    </>}
    {tool==='Clonar'&&source&&<Button secondary icon={Crosshair} disabled={picking} onPress={()=>setPicking(true)}>{t('Elegir otro origen')}</Button>}
    {tool==='Borrar'&&pending.length>0&&<View style={styles.row}>
     <Button secondary style={styles.half} onPress={()=>setPending([])}>{t('Limpiar')}</Button>
     <Button style={styles.half} onPress={()=>void erase()}>{t('Borrar')}</Button>
    </View>}
    <Chips items={tools} value={tool} onChange={select}/>
   </View>
  </SafeAreaView>
 </Modal>;
}
const styles=StyleSheet.create({
 bar:{height:56,paddingHorizontal:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 row:{flexDirection:'row',alignItems:'center',gap:8},
 save:{minHeight:44},
 half:{flex:1},
 stage:{flex:1},
 empty:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
 badge:{position:'absolute',top:10,left:10,backgroundColor:C.black,paddingHorizontal:8,paddingVertical:5,borderRadius:6},
 panel:{paddingHorizontal:18,paddingTop:8,paddingBottom:6,gap:4},
 status:{flexDirection:'row',alignItems:'center',gap:8,minHeight:36},
 colors:{gap:4,paddingVertical:4},
 color:{width:44,height:44,borderRadius:22,borderWidth:2,alignItems:'center',justifyContent:'center'},
 swatch:{width:32,height:32,borderRadius:16},
});
