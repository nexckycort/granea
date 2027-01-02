import {useCallback,useImperativeHandle,useMemo,useRef,useState,type RefObject} from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import {Appear} from '../components/ui/appear';
import {showToast} from '../components/ui/toast';
import {haptic} from '../components/ui/haptics';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Eye,EyeOff} from 'lucide-react-native';
import {Button,Header,IconButton,Segments,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {CutoutCanvas,type Behind,type Tool} from './cutout-canvas';
import {exportCutout,moveToGallery,type Backdrop} from './cutout-engine';
import {failureActions,requireGallery} from '../lib/permissions';
import {addStroke,baseOf,clearMarks,hasMarks,noEdits,targets,togglePoint,undo,type Target} from './cutout-model';
import {BackdropPanel,MaskPanel,RefinePanel,type OutputSize} from './cutout-panels';
import {defaultEdge} from './cutout-shader';
import {canDetectHair,canDetectObject} from './detect-masks';
import {useBackdrop,useCutout} from './use-cutout';
import {reportError} from '../lib/report-error';

const emptyNotes:Record<Target,string>={
 Sujeto:'No se encontró un sujeto. Márcalo en Refinar con un punto o con el pincel.',
 Fondo:'No se encontró un sujeto. Márcalo en Refinar con un punto o con el pincel.',
 Cabello:'No se encontró cabello. Márcalo en Refinar con un punto o con el pincel.',
 Cielo:'No se encontró cielo. Márcalo en Refinar con un punto o con el pincel.',
};
const subjects=['Personas','Objeto principal'] as const;
const tabs=['Máscara','Refinar','Fondo nuevo'] as const;

/**
 * Full-screen tool that opens as soon as it is mounted. It works on `photo` with its saved edits and
 * never changes it. The PNG goes to the photo library or, as a new copy, to `save`, which receives the URI
 * of a cache file it must copy before it resolves. The tool then calls `close`. A rejected `save` keeps the tool open with every correction.
 */
export function Cutout({photo,photos,close,save,backRef}:{backRef?:RefObject<(()=>void)|null>;photo:Photo;photos:Photo[];close:()=>void;save:(uri:string)=>Promise<void>}){
 const t=useTranslation();
 const [tab,setTab]=useState<typeof tabs[number]>('Máscara');
 const [target,setTarget]=useState<Target>('Sujeto');
 const [options]=useState(()=>canDetectHair()?targets:targets.filter(item=>item!=='Cabello'));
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
 const [subject,setSubject]=useState<typeof subjects[number]>('Personas');
 const automatic=baseOf(target);
 const base=automatic==='subject'&&subject==='Objeto principal'?'object':automatic;
 const marks=edits[base].current;
 const {workspace,found,ready,brush,person}=useCutout(photo,base,marks,error=>{
  showDialog(t('No se pudo preparar el recorte.'),error instanceof Error?t(error.message):undefined);
  close();
 });
 const others=useMemo(()=>tab==='Fondo nuevo'?photos.filter(item=>item.id!==photo.id):[],[tab,photos,photo.id]);
 const behindImage=useBackdrop(backdrop,()=>{
  showDialog(t('No se pudo abrir la foto de fondo.'));
  setBackdrop({kind:'none'});
 });
 const overlay=tab!=='Fondo nuevo'&&!result;
 const look=useMemo(()=>({target,keep,edge,overlay}),[target,keep,edge,overlay]);
 const behind=useMemo<Behind>(()=>backdrop.kind==='photo'?{kind:'image',image:behindImage}:backdrop,[backdrop,behindImage]);
 const dismiss=useCallback(()=>{
  if(saving.current){saving.current.abort();return;}
  if(!hasMarks(edits)){close();return;}
  showDialog(t('¿Descartar el recorte?'),t('La foto original se conservará.'),[
   {text:t('Cancelar'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 },[edits,close,t]);

 useImperativeHandle(backRef??null,()=>dismiss,[dismiss]);

 function full(message:string){haptic('warn');showToast(message);}
 function choose(next:Target){
  setTarget(next);
  // Selecting the sky is usually a step towards replacing it.
  setKeep(next!=='Cielo');
 }
 async function finish(destination:'gallery'|'copy'){
  if(saving.current||!found||!ready||!workspace||!brush||empty)return;
  const controller=new AbortController();
  saving.current=controller;
  setBusy(true);
  try{
   if(destination==='gallery')await requireGallery();
   const uri=await exportCutout({photo,look,mask:found.image,guide:workspace.guide,brush,backdrop,size,signal:controller.signal});
   if(destination==='gallery'){
    await moveToGallery(uri);
    haptic('success');
    showToast(t('PNG guardado en tu galería'));
    return;
   }
   await save(uri);
   saving.current=null;
   close();
  }catch(error){
   if(!controller.signal.aborted)reportError('cutout-save',error);
   if(!controller.signal.aborted)showDialog(t('No se pudo guardar el recorte.'),error instanceof Error?t(error.message):undefined,failureActions(error,t));
  }finally{
   saving.current=null;
   setBusy(false);
  }
 }
 const ratio=workspace?workspace.photo.width()/workspace.photo.height():1;
 const width=Math.floor(Math.min(area.width,area.height*ratio)),height=Math.floor(width/ratio);
 const empty=!!found&&found.coverage===0&&!marks.strokes.length;
 const note=!found?t('Analizando la foto…')
  :empty?t(emptyNotes[target])
  :target==='Cielo'&&found.doubtful?t('Revisa el cielo en Refinar. Las paredes y los fondos lisos pueden confundirse con el cielo.')
  :found.doubtful&&found.detected?t('Resultado dudoso. Revísalo y corrígelo en Refinar.')
  :found.doubtful?t('Resultado dudoso: los colores de ambos lados se parecen. Corrígelo en Refinar.')
  :t('Lo que se quitará aparece en rojo.');
 const method=!found?'':found.detected?t('Selección con un modelo que funciona en tu dispositivo, sin conexión. Revisa el pelo fino, las transparencias y los bordes con poco contraste.')
  :t('Selección por color y contraste, sin inteligencia artificial. Revisa el pelo, las transparencias y los bordes con poco contraste.');
 const screen=<SafeAreaView style={s.screen}>
   <Header title={t('Recortar sujeto')} back={dismiss} right={busy||(!ready&&found)?<ActivityIndicator color={C.amber}/>
    :!ready||tab==='Fondo nuevo'?null:<IconButton icon={result?EyeOff:Eye} label={t(result?'Ver la máscara':'Ver el resultado')} onPress={()=>setResult(!result)}/>}/>
   <View style={styles.stage} onLayout={({nativeEvent:{layout}})=>{
    if(layout.width!==area.width||layout.height!==area.height)setArea(layout);
   }} pointerEvents={busy?'none':'auto'}>
    {workspace&&found&&brush&&width>0?<CutoutCanvas workspace={workspace} mask={found.image} brush={brush} look={look} behind={behind}
     points={marks.points} target={target} tool={tab==='Refinar'?tool:null} width={width} height={height}
     onPoint={(point,reach)=>{
      const next=togglePoint(edits,base,point,reach);
      if(next===edits)full(t('Llegaste al máximo de puntos. Borra uno o usa el pincel.'));
      setEdits(next);
     }}
     onStroke={stroke=>{
      const next=addStroke(edits,base,stroke);
      if(next===edits)full(t('Llegaste al máximo de trazos. Deshaz alguno para continuar.'));
      setEdits(next);
     }}/>:<ActivityIndicator color={C.sand}/>}
   </View>
   <View style={styles.panel} pointerEvents={busy?'none':'auto'}>
    {/* Reserve the panel before mounting its animated controls, so the stage keeps its size. */}
    {area.width>0?<ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
     {tab==='Máscara'?<MaskPanel options={options} target={target} keep={keep} note={note} method={method} onTarget={choose} onKeep={setKeep}>
       {automatic==='subject'&&person&&canDetectObject()?<Segments items={subjects} value={subject} onChange={setSubject}/>:null}
      </MaskPanel>
      :tab==='Refinar'?<RefinePanel tool={tool} edge={edge} canUndo={edits[base].past.length>0} onTool={setTool} onEdge={setEdge}
       onUndo={()=>setEdits(old=>undo(old,base))} onClear={()=>setEdits(old=>clearMarks(old,base))}/>
      :<BackdropPanel photos={others} backdrop={backdrop} size={size} onBackdrop={setBackdrop} onSize={setSize}/>}
    </ScrollView>:<View style={styles.scroll}/>}
    <Segments underline items={tabs} value={tab} onChange={setTab}/>
    {busy?<Txt size={13} color={C.muted}>{t('Creando el PNG. Vuelve atrás para cancelar.')}</Txt>
     :<View style={styles.actions}>
      <Button secondary style={styles.action} disabled={!ready||empty} onPress={()=>void finish('copy')}>{t('Crear copia')}</Button>
      <Button style={styles.action} disabled={!ready||empty} onPress={()=>void finish('gallery')}>{t('Guardar PNG')}</Button>
     </View>}
   </View>
  </SafeAreaView>;
 if(backRef)return <Appear style={s.screen}>{screen}</Appear>;
 return <Modal visible animationType="slide" onRequestClose={dismiss}>{screen}</Modal>;
}

const styles=StyleSheet.create({
 stage:{flex:1,alignItems:'center',justifyContent:'center'},
 panel:{padding:16,gap:10},
 actions:{flexDirection:'row',gap:10},
 action:{flex:1},
 scroll:{height:200,flexGrow:0},
 content:{gap:10,paddingBottom:4},
});
