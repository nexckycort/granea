import {panelSession,timeline,toggleActivity,travel} from './editor-state';
import {AdjustmentSlider,type NumKey} from './adjustment-slider';
import {FaceRings} from '../makeup/face-rings';
import {useSelectedPerson} from '../makeup/use-selected-person';
import {eyeSharpness,personRetouch,setPersonRetouch,shareableEdit} from '../makeup/person-edit';
import {Curves} from './curves';
import {DetailPanel} from './detail-panel';
import {Studio} from './studio';
import {useRecovery} from './use-recovery';
import {usePanelHistory} from './use-panel-history';
import {useFocusEffect} from 'expo-router';
import {PreviewGestures} from './preview-gestures';
import {PresetGallery} from '../presets/preset-gallery';
import {MotionPhotoPreview} from '../composition/motion-photo-preview';
import {PhotoStampPanel} from '../stamp/photo-stamp-panel';
import {CompositionBrush} from '../composition/composition-brush';
import {CompositionPanel} from '../composition/composition-panel';
import {LayerPanel} from '../layers/layer-panel';
import {RetouchPanel} from '../makeup/makeup-panel';
import React,{useCallback,useEffect,useState} from 'react';
import {useLatest} from '../lib/use-latest';
import {QuickExport} from "../export/quick-export";
import { View, ScrollView, StyleSheet, useWindowDimensions, BackHandler } from 'react-native';
import {Appear} from '../components/ui/appear';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PhotoLabel,SplitView} from './split-view';
import {EditHud,useHud} from './edit-hud';
import {barHeight,compareHeight,panelHeight,presetSize,previewBox} from './preview-layout';
import {historyLabel} from '../i18n/copy';
import {ArrowLeft,Undo2,Redo2,Ellipsis,FlaskConical,ScanLine,Eye,SplitSquareHorizontal,RotateCcw,FlipHorizontal2,Brush,Target,History,Bookmark,Heart,Copy,ClipboardPaste} from 'lucide-react-native';
import Svg,{Line,Circle as Dot,Rect as SvgRect} from 'react-native-svg';
import {C} from '../theme/theme';
import {Edit,Photo,ColorBand,Mask,bands,bandColors,addStep,photoRecipeEdit,pastePhotoEdit,cropSize,freshEdit,clamp,type Recipe} from './model';
import {PhotoRender,original} from '../render/engine';
import {Txt,IconButton,Button,Chips,Control,Group,Row,Sheet,s} from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import {EditorNav,PanelTitle} from './editor-nav';
import {categoryOf,type Panel} from './editor-categories';
export type {Panel} from './editor-categories';
const exposureLabel=(v:number)=>(v/50).toFixed(2);
const lightControls:{name:string;k:NumKey}[]=[{name:'Exposición',k:'exposure'},{name:'Contraste',k:'contrast'},{name:'Altas luces',k:'highlights'},{name:'Sombras',k:'shadows'},{name:'Blancos',k:'whites'},{name:'Negros',k:'blacks'}];

export function Editor({focused,photo,onSave,onBack,onExport,onHistory,onRecipe,onFavorite,initialPanel,recipes,onRecipes,copied,onCopy,onFace,faceFailed}:{focused?:boolean;photo:Photo;onFace:(id:string)=>void;faceFailed:boolean;recipes:Recipe[];onRecipes:(recipes:Recipe[])=>void;copied:Edit|null;onCopy:(edit:Edit)=>void;onSave:(photo:Photo)=>void;onBack:()=>void;onExport:(photo:Photo)=>void;onHistory:(photo:Photo)=>void;onRecipe:(edit:Edit)=>void;onFavorite:()=>void;initialPanel?:Panel}){
 const t = useTranslation();
 const draft=usePanelHistory(photo.edit);const {edit,update,reset:setEdit}=draft;const [session,setSession]=useState(()=>panelSession(initialPanel??null,photo.edit));
 const {panel,base,activity}=session;
 const playing=activity==='playing',painting=activity==='painting';
 const setPlaying=(active:boolean)=>setSession(s=>toggleActivity(s,'playing',active));
 const setPainting=(active:boolean)=>setSession(s=>toggleActivity(s,'painting',active));
 const [steps,setSteps]=useState(()=>timeline(photo.history));
 const {history,redo}=steps;
 const person=useSelectedPerson(photo);
 useRecovery(photo,edit,!focused&&panel!==null,person.face);
 const [studio,setStudio]=useState(false);
 const currentPhoto=React.useMemo(()=>({...photo,edit,history}),[photo,edit,history]);
 const [holding,setHolding]=useState(false);
 const [band,setBand]=useState<ColorBand>('Rojo');const [compare,setCompare]=useState<'off'|'before'|'split'>('off');
 const [menu,setMenu]=useState(false);
 const window=useWindowDimensions(),insets=useSafeAreaInsets();
 const [size,setSize]=useState({width:window.width,height:window.height-insets.top-insets.bottom});const [navHeight,setNavHeight]=useState(59);
 const panelH=panelHeight(window.height),box=previewBox(size,navHeight,panel?panelH:null);
 const hud=useHud();
 const change=useCallback((delta:Partial<Edit>)=>update(e=>({...e,...delta})),[update]);
 const selectFilter=useCallback((filter:string)=>update(value=>({...value,filter})),[update]);
 const selectRecipe=useCallback((recipe:Recipe)=>update(value=>photoRecipeEdit(value,recipe)),[update]);

 useEffect(()=>{if(photo.face===undefined&&(panel==='Maquillaje'||panel==='Ojos'||edit.makeup||edit.eyes))onFace(photo.id);},[photo.face,photo.id,panel,edit.makeup,edit.eyes,onFace]);
 const flush=(name:string)=>{
  person.commit(edit);
  const current={...photo,face:person.face,edit:history.at(-1)?.edit??photo.edit,history};
  const next=addStep(current,edit,name);
  if(next===current)return next;
  setSteps(timeline(next.history));onSave(next);return next;
 };
 const open=(p:Panel)=>{if(p===panel)return;if(panel)flush(panel);setEdit(edit);setSession(panelSession(p,edit));setCompare('off');};
 const commit=()=>{flush(panel??'Ajustes');setEdit(edit);setSession(panelSession(null,edit));setCompare('off');};
 const cancel=()=>{person.cancel();setEdit(base);setSession(panelSession(null,edit));setCompare('off');};
 const savePhoto=()=>flush(panel??'Edición');
 const paste=(source:Edit)=>{person.commit(edit);const p=pastePhotoEdit({...photo,history,edit},source);setEdit(p.edit);setSteps(timeline(p.history));onSave(p);setSession(panelSession(null,edit));setCompare('off');};
 const back=()=>{savePhoto();onBack();};
 const navigate=useLatest((next:Panel)=>{if(next==='Filtros'&&panel==='Filtros')commit();else open(next);});
 const openPanel=useCallback((next:Panel)=>navigate.current(next),[navigate]);
 const onHardwareBack=useLatest(()=>{if(panel)commit();else back();return true;});
 useFocusEffect(useCallback(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>onHardwareBack.current());return()=>sub.remove();},[onHardwareBack]));
 const move=(direction:'undo'|'redo')=>{
  const next=travel(steps,direction);
  if(next===steps)return;
  const edit=next.history[next.history.length-1].edit;
  setSteps(next);setEdit(edit);onSave({...photo,history:next.history,edit});
  hud.show(t(direction==='undo'?'Deshacer':'Rehacer')+' · '+historyLabel((direction==='undo'?steps.history.at(-1)!:steps.redo[0]).name,t));
 };
 const undo=()=>{if(panel){draft.undo();hud.show(t('Deshacer'));}else move('undo');};
 const redoIt=()=>{if(panel){draft.redo();hud.show(t('Rehacer'));}else move('redo');};
 const geometry=cropSize(photo.width,photo.height,edit);const ratio=geometry.w/geometry.h;
 const pw=Math.max(1,Math.min(box.w,box.h*ratio));const ph=pw/ratio;
 const control=(k:NumKey,name:string,min=-100,max=100,format?:(v:number)=>string)=><AdjustmentSlider key={k} field={k} name={t(name)} value={edit[k]} change={change} min={min} max={max} format={format}/>;
 const createMask=(type:Mask['type'])=>change({mask:{type,x:.5,y:.5,radius:.35,exposure:0,contrast:0,saturation:0,invert:false}});
 const mask=edit.mask;
 const compareOriginal={...original,crop:edit.crop,rotation:edit.rotation,flip:edit.flip,straighten:edit.straighten,perspective:edit.perspective};
 const sliderBody=(content:React.ReactNode)=><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{gap:4,paddingBottom:12}}>{content}</ScrollView>;
 function panelBody(){
  if(panel==='Fecha y texto')return <PhotoStampPanel stamp={edit.stamp} captured={photo.created} onChange={stamp=>change({stamp})}/>;
  if(panel==='Composición')return <CompositionPanel photoId={photo.id} alignment={{uri:photo.preview,aspect:photo.width/photo.height}} value={edit.composition} onChange={composition=>change({composition})} painting={painting} onPainting={setPainting} playing={playing} onPlaying={setPlaying}/>;
  if(panel==='Maquillaje'||panel==='Ojos')return <RetouchPanel panel={panel} select={person.select} face={faceFailed?'failed':person.selected} noise={edit.cleanup?.noise} layers={edit.layers} value={personRetouch(edit,person.id)} change={patch=>update(value=>setPersonRetouch(value,person.id,patch))}/>;
  if(panel==='Capas')return <LayerPanel noise={edit.cleanup?.noise} eyeSharpness={eyeSharpness(edit)} layers={edit.layers??[]} onChange={layers=>change({layers})}/>;
  if(panel==='Filtros')return <PresetGallery size={presetSize(panelH)} photo={photo} edit={edit} recipes={recipes} onRecipes={onRecipes}
   onFilter={selectFilter} onRecipe={selectRecipe}
   onIntensity={intensity=>change({intensity})}/>;
  if(panel==='Luz')return sliderBody(lightControls.map(({name,k})=>control(k,name,-100,100,k==='exposure'?exposureLabel:undefined)));
  if(panel==='Color'||panel==='HSL')return sliderBody(<>{panel==='Color'?<>{control('temperature','Temperatura')}{control('tint','Matiz')}{control('vibrance','Intensidad')}{control('saturation','Saturación')}</>:<><View style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:12}}>{bands.map((b,i)=><Press scale={.88} key={b} accessibilityRole="button" accessibilityState={{selected:band===b}} hitSlop={9} accessibilityLabel={t(b)} onPress={()=>{haptic('tick');setBand(b);}} style={{width:26,height:26,borderRadius:15,borderColor:band===b?C.ink:'transparent',borderWidth:2,padding:3}}><View style={{flex:1,backgroundColor:bandColors[i],borderRadius:12}}/></Press>)}</View>{['Tono','Saturación','Luminancia'].map((n,i)=><Control key={n} name={t(n)} value={edit.hsl[band][i]} onChange={v=>{const arr=[...edit.hsl[band]] as [number,number,number];arr[i]=v;change({hsl:{...edit.hsl,[band]:arr}})}}/>)}</>}</>);
  if(panel==='Curvas')return sliderBody(<Curves edit={edit} set={change}/>);
  if(panel==='Detalles')return <DetailPanel edit={edit} change={change}/>;
  if(panel==='Película'||panel==='Grano'||panel==='Viñeta')return sliderBody(<>{control('grain','Grano',0)}{control('fade','Desvanecer',0)}{control('vignette','Viñeta',0)}</>);
  if(panel==='Recortar'||panel==='Perspectiva')return sliderBody(<><Chips items={['Libre','1:1','4:5','3:4','9:16','16:9','3:2']} value={edit.crop} onChange={crop=>change({crop})}/>{control('straighten','Enderezar',-45,45,v=>v.toFixed(0)+'°')}{control('perspective','Perspectiva',-45,45)}<View style={{flexDirection:'row',justifyContent:'space-around'}}><IconButton icon={RotateCcw} label={t('Rotar 90 grados')} onPress={()=>change({rotation:(edit.rotation+90)%360})}/><IconButton icon={FlipHorizontal2} label={t('Voltear')} onPress={()=>change({flip:!edit.flip})}/><IconButton icon={Undo2} label={t('Restablecer recorte')} onPress={()=>change({rotation:0,flip:false,crop:'Libre',straighten:0,perspective:0})}/></View></>);
  if(panel==='Máscaras')return sliderBody(<>{!mask?<Group><Row title="Radial" icon={Target} onPress={()=>createMask('Radial')}/><Row title={t('Degradado')} icon={ScanLine} onPress={()=>createMask('Degradado')}/><Row title={t('Pincel circular')} icon={Brush} onPress={()=>createMask('Pincel')}/></Group>:<><Chips items={['Radial','Degradado','Pincel']} value={mask.type} onChange={type=>change({mask:{...mask,type}})}/><Txt size={12} color={C.muted}>{t('Toca la foto para mover la máscara.')}</Txt><Control name={t('Tamaño')} min={10} max={95} resetValue={35} value={mask.radius*100} onChange={v=>change({mask:{...mask,radius:v/100}})}/>{(['exposure','contrast','saturation'] as const).map((k,i)=><Control key={k} name={t(['Exposición','Contraste','Saturación'][i])} value={mask[k]} onChange={v=>change({mask:{...mask,[k]:v}})}/>)}<View style={{flexDirection:'row',gap:10}}><Button secondary style={{flex:1}} onPress={()=>change({mask:{...mask,invert:!mask.invert}})}>{mask.invert?t('Invertida'):t('Invertir')}</Button><Button secondary style={{flex:1}} onPress={()=>change({mask:null})}>{t('Eliminar')}</Button></View></>}</>);
  return null;
 }
 const category=categoryOf(panel);
 const cropping=panel==='Recortar'||panel==='Perspectiva';
 // The mask and brush overlays use touches on the photo, so hold-to-compare stays off there.
 const previewTouch=compare!=='split'&&!(panel==='Máscaras'&&mask)&&!(panel==='Composición'&&painting);
 const filmPanel=panel==='Grano'||panel==='Viñeta';
 return <View style={s.screen} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(v=>v.width===width&&v.height===height?v:{width,height});}} {...draft.touches}>
 <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:9,height:barHeight}}><IconButton icon={ArrowLeft} label={t('Volver')} onPress={focused?onBack:back}/><View style={{flexDirection:'row',gap:3}}><IconButton haptic="tap" icon={Undo2} label={t('Deshacer')} onPress={undo} disabled={panel?!draft.canUndo:history.length<2}/><IconButton haptic="tap" icon={Redo2} label={t('Rehacer')} onPress={redoIt} disabled={panel?!draft.canRedo:!redo.length}/></View><View style={{flexDirection:'row',alignItems:'center'}}>{focused?<Button onPress={()=>onExport(savePhoto())}>{t('Listo')}</Button>:<><IconButton icon={FlaskConical} label={t('Laboratorio')} onPress={()=>{commit();setStudio(true);}}/><QuickExport savePhoto={savePhoto} options={onExport}/><IconButton icon={Ellipsis} label={t('Más opciones')} onPress={()=>setMenu(true)}/></>}</View></View>
 <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:C.bg,overflow:'hidden'}}>
 <View style={{width:pw,height:ph,overflow:'hidden',borderRadius:0,backgroundColor:C.surface}}><PreviewGestures overlay={(panel==='Maquillaje'||panel==='Ojos')&&person.selected&&!holding&&compare==='off'?<FaceRings photo={photo} edit={edit} width={pw} height={ph} selected={person.selected} select={person.select}/>:null} width={pw} height={ph} enabled={previewTouch} zoomable={!cropping} onCompare={setHolding}><MotionPhotoPreview direct playing={playing&&panel==='Composición'&&compare==='off'} uri={photo.preview} placeholder={photo.thumb} face={person.face} edit={compare==='before'||holding?compareOriginal:edit} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></PreviewGestures>
 {(holding||compare==='before')&&<PhotoLabel text={t('Antes')}/>}
 {compare==='split'&&<SplitView width={pw} height={ph}><PhotoRender uri={photo.preview} edit={compareOriginal} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></SplitView>}
 {compare==='off'&&panel==='Composición'&&painting&&edit.composition?.kind==='double-exposure'&&edit.composition.mask&&
  <CompositionBrush edit={edit} width={pw} height={ph} sourceWidth={photo.width} sourceHeight={photo.height} onChange={composition=>change({composition})}/>}
 {compare==='off'&&cropping&&<Svg width={pw} height={ph} style={StyleSheet.absoluteFill} pointerEvents="none"><SvgRect x={1} y={1} width={pw-2} height={ph-2} stroke={C.ink} fill="transparent" strokeWidth={1.5}/>{[1,2].map(i=><React.Fragment key={i}><Line x1={pw*i/3} y1={0} x2={pw*i/3} y2={ph} stroke="#ffffff80"/><Line x1={0} y1={ph*i/3} x2={pw} y2={ph*i/3} stroke="#ffffff80"/></React.Fragment>)}</Svg>}
 {compare==='off'&&panel==='Máscaras'&&mask&&<><Svg width={pw} height={ph} style={StyleSheet.absoluteFill} pointerEvents="none">{mask.type==='Degradado'?<><Line x1={0} y1={ph*mask.y} x2={pw} y2={ph*mask.y} stroke={C.ink} strokeWidth={2}/><Line x1={0} y1={ph*(mask.y-mask.radius)} x2={pw} y2={ph*(mask.y-mask.radius)} stroke="#ffffff80"/></>:<Dot cx={mask.x*pw} cy={mask.y*ph} r={mask.radius*ph} fill="#ffffff08" stroke={C.ink} strokeWidth={1.2}/>}<Dot cx={mask.x*pw} cy={mask.y*ph} r={5} fill={C.ink}/></Svg><View style={StyleSheet.absoluteFill} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderGrant={e=>change({mask:{...mask,x:clamp(e.nativeEvent.locationX/pw,0,1),y:clamp(e.nativeEvent.locationY/ph,0,1)}})} onResponderMove={e=>change({mask:{...mask,x:clamp(e.nativeEvent.locationX/pw,0,1),y:clamp(e.nativeEvent.locationY/ph,0,1)}})}/></>}
 </View>
 {panel&&<View pointerEvents="box-none" style={overlay.bar}>
  <View style={overlay.buttons}><IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} color={compare==='split'?C.amber:C.ink} onPress={()=>setCompare(c=>c==='split'?'off':'split')}/></View>
 </View>}
 <EditHud message={hud.message}/>
 </View>
 {panel?<View style={{height:panelH,backgroundColor:C.bg,paddingHorizontal:17,paddingBottom:7,borderTopWidth:1,borderColor:C.line}}><PanelTitle title={t(category?.name==='Presets'?'Estilos':category?.name??panel)} cancel={cancel} commit={commit}/>{category&&category.panels.length>1&&<View style={{paddingBottom:6}}><Chips items={[...category.panels]} value={filmPanel?'Película':panel} onChange={next=>open(next as Panel)}/></View>}<Appear key={panel} rise={10} style={{flex:1}}>{panelBody()}</Appear></View>:<View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,height:compareHeight}}><IconButton icon={Eye} label={t('Ver original')} color={compare==='before'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='before'?'off':'before')}/><IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} color={compare==='split'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='split'?'off':'split')}/></View>}
 {studio&&<Studio photo={currentPhoto} close={()=>setStudio(false)} apply={(next,name)=>{
  const result=addStep({...photo,edit,history},next,name);
  setEdit(result.edit);setSteps(timeline(result.history));onSave(result);setStudio(false);
 }}/>}
 <View onLayout={e=>setNavHeight(e.nativeEvent.layout.height)}><EditorNav focused={focused} current={category?.name??''} open={openPanel}/></View>
 <Sheet visible={menu} title={t('Opciones de edición')} onClose={()=>setMenu(false)}><Group><Row title={photo.favorite?t('Quitar de favoritas'):t('Añadir a favoritas')} icon={Heart} onPress={()=>{onFavorite();setMenu(false);}}/><Row title={t('Copiar edición')} icon={Copy} onPress={()=>{setMenu(false);onCopy(shareableEdit(edit));}}/>{copied&&<Row title={t('Pegar edición')} icon={ClipboardPaste} onPress={()=>{setMenu(false);paste(copied);}}/>}<Row title={t('Guardar como preset')} icon={Bookmark} onPress={()=>{setMenu(false);onRecipe(shareableEdit(edit));}}/><Row title={t('Historial de edición')} icon={History} onPress={()=>{setMenu(false);onHistory(savePhoto());}}/><Row title={t('Restablecer edición')} icon={RotateCcw} onPress={()=>{setMenu(false);person.cancel();const next=freshEdit();setEdit(next);const p=addStep({...photo,history,edit},next,'Restablecer');setSteps(timeline(p.history));onSave(p);setSession(panelSession(null,edit));setCompare('off');hud.show(t('Edición restablecida'));}}/></Group></Sheet>
 </View>
}

const overlay=StyleSheet.create({
 bar:{position:'absolute',right:6,bottom:6},
 buttons:{flexDirection:'row',borderRadius:22,backgroundColor:'#0009'},
});
