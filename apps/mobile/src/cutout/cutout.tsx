import {useCallback,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Modal,ScrollView,StyleSheet,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Eye,EyeOff} from 'lucide-react-native';
import {Button,Header,IconButton,Segments,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {CutoutCanvas,type Behind,type Tool} from './cutout-canvas';
import {exportCutout,type Backdrop} from './cutout-engine';
import {addStroke,baseOf,clearMarks,hasMarks,maxPoints,maxStrokes,noEdits,togglePoint,undo,type Target} from './cutout-model';
import {BackdropPanel,MaskPanel,RefinePanel,type OutputSize} from './cutout-panels';
import {defaultEdge} from './cutout-shader';
import {useBackdrop,useCutout} from './use-cutout';

const tabs=['Máscara','Refinar','Fondo nuevo'] as const;

/**
 * Full-screen tool that opens as soon as it is mounted. It works on `photo` with its saved edits and
 * never changes it. `save` receives the URI of a cache PNG that must be copied before it resolves; the tool then
 * calls `close`. A rejected `save` keeps the tool open with every correction.
 */
export function Cutout({photo,photos,close,save}:{photo:Photo;photos:Photo[];close:()=>void;save:(uri:string)=>Promise<void>}){
 const t=useTranslation();
 const [tab,setTab]=useState<typeof tabs[number]>('Máscara');
 const [target,setTarget]=useState<Target>('Sujeto');
 const [keep,setKeep]=useState(true);
 const [edits,setEdits]=useState(noEdits);
 const [edge,setEdge]=useState(defaultEdge);
 const [tool,setTool]=useState<Tool>({kind:'point',add:true,size:.06});
 const [backdrop,setBackdrop]=useState<Backdrop>({kind:'none'});
 const [size,setSize]=useState<OutputSize>('Original');
 const [result,setResult]=useState(false);
 const [busy,setBusy]=useState(false);
 const [area,setArea]=useState({width:0,height:0});
 const saving=useRef<AbortController|null>(null);
 const base=baseOf(target);
 const marks=edits[base].current;
 const {workspace,found,ready,brush}=useCutout(photo,base,marks,error=>{
  Alert.alert(t('No se pudo preparar el recorte.'),error instanceof Error?t(error.message):undefined);
  close();
 });
 const others=useMemo(()=>photos.filter(item=>item.id!==photo.id),[photos,photo.id]);
 const behindImage=useBackdrop(backdrop,()=>{
  Alert.alert(t('No se pudo abrir la foto de fondo.'));
  setBackdrop({kind:'none'});
 });
 const overlay=tab!=='Fondo nuevo'&&!result;
 const look=useMemo(()=>({target,keep,edge,overlay}),[target,keep,edge,overlay]);
 const behind=useMemo<Behind>(()=>backdrop.kind==='photo'?{kind:'image',image:behindImage}:backdrop,[backdrop,behindImage]);
 const dismiss=useCallback(()=>{
  if(saving.current){saving.current.abort();return;}
  if(!hasMarks(edits)){close();return;}
  Alert.alert(t('¿Descartar el recorte?'),t('La foto original se conservará.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 },[edits,close,t]);

 function choose(next:Target){
  setTarget(next);
  // Selecting the sky is usually a step towards replacing it.
  setKeep(next!=='Cielo');
 }
 async function finish(){
  if(saving.current||!found||!ready||!workspace||!brush||empty)return;
  const controller=new AbortController();
  saving.current=controller;
  setBusy(true);
  try{
   const uri=await exportCutout({photo,look,mask:found.image,guide:workspace.guide,brush,backdrop,size,signal:controller.signal});
   await save(uri);
   saving.current=null;
   close();
  }catch(error){
   if(!controller.signal.aborted)Alert.alert(t('No se pudo guardar el recorte.'),error instanceof Error?t(error.message):undefined);
  }finally{
   saving.current=null;
   setBusy(false);
  }
 }
 const ratio=workspace?workspace.photo.width()/workspace.photo.height():1;
 const width=Math.floor(Math.min(area.width,area.height*ratio)),height=Math.floor(width/ratio);
 const empty=!!found&&found.coverage===0&&!marks.strokes.length;
 const note=!found?t('Analizando la foto…')
  :empty?t(target==='Cielo'?'No se encontró cielo. Márcalo en Refinar con un punto o con el pincel.':'No se encontró un sujeto. Márcalo en Refinar con un punto o con el pincel.')
  :found.doubtful?t('Resultado dudoso: los colores de ambos lados se parecen. Corrígelo en Refinar.')
  :t('Lo que se quitará aparece en rojo.');
 return <Modal visible animationType="slide" onRequestClose={dismiss}>
  <SafeAreaView style={s.screen}>
   <Header title={t('Recortar sujeto')} back={dismiss} right={busy||!ready?<ActivityIndicator color={C.amber}/>
    :tab==='Fondo nuevo'?null:<IconButton icon={result?EyeOff:Eye} label={t(result?'Ver la máscara':'Ver el resultado')} onPress={()=>setResult(!result)}/>}/>
   <View style={styles.stage} onLayout={event=>setArea(event.nativeEvent.layout)} pointerEvents={busy?'none':'auto'}>
    {workspace&&found&&brush&&width>0?<CutoutCanvas workspace={workspace} mask={found.image} brush={brush} look={look} behind={behind}
     points={marks.points} target={target} tool={tab==='Refinar'?tool:null} width={width} height={height}
     onPoint={(point,reach)=>{
      if(marks.points.length>=maxPoints)Alert.alert(t('Llegaste al máximo de puntos. Borra uno o usa el pincel.'));
      setEdits(old=>togglePoint(old,base,point,reach));
     }}
     onStroke={stroke=>{
      if(marks.strokes.length>=maxStrokes)Alert.alert(t('Llegaste al máximo de trazos. Deshaz alguno para continuar.'));
      setEdits(old=>addStroke(old,base,stroke));
     }}/>:<ActivityIndicator color={C.sand}/>}
   </View>
   <View style={styles.panel} pointerEvents={busy?'none':'auto'}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
     {tab==='Máscara'?<MaskPanel target={target} keep={keep} note={note} onTarget={choose} onKeep={setKeep}/>
      :tab==='Refinar'?<RefinePanel tool={tool} edge={edge} canUndo={edits[base].past.length>0} onTool={setTool} onEdge={setEdge}
       onUndo={()=>setEdits(old=>undo(old,base))} onClear={()=>setEdits(old=>clearMarks(old,base))}/>
      :<BackdropPanel photos={others} backdrop={backdrop} size={size} onBackdrop={setBackdrop} onSize={setSize}/>}
    </ScrollView>
    <Segments underline items={tabs} value={tab} onChange={setTab}/>
    {busy?<Txt size={13} color={C.muted}>{t('Creando el PNG. Vuelve atrás para cancelar.')}</Txt>
     :<Button disabled={!ready||empty} onPress={()=>void finish()}>{t(backdrop.kind==='none'?'Guardar PNG transparente':'Guardar PNG con fondo')}</Button>}
   </View>
  </SafeAreaView>
 </Modal>;
}

const styles=StyleSheet.create({
 stage:{flex:1,alignItems:'center',justifyContent:'center'},
 panel:{padding:16,gap:10},
 scroll:{height:200,flexGrow:0},
 content:{gap:10,paddingBottom:4},
});
