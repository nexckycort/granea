import {captureDate} from '../library/capture-date';
import {PhotoDetails} from '../library/photo-details-sheet';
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
import {LivePhoto} from './live-photo';
import {PhotoStampPanel} from '../stamp/photo-stamp-panel';
import {CompositionBrush} from '../composition/composition-brush';
import {CompositionPanel} from '../composition/composition-panel';
import {MaskCanvas} from '../masks/mask-canvas';
import {MaskPanel} from '../masks/mask-panel';
import {useMasks} from '../masks/use-masks';
import {FilmPicker} from '../frames/film-controls';
import {sameFilm,withoutFilm} from '../frames/film-geometry';
import {cameras} from '../camera/analog-camera';
import {LayerPanel} from '../layers/layer-panel';
import {RetouchPanel} from '../makeup/makeup-panel';
import React,{startTransition,useCallback,useEffect,useState} from 'react';
import {useLatest} from '../lib/use-latest';
import {QuickExport} from "../export/quick-export";
import { View, ScrollView, StyleSheet, useWindowDimensions, BackHandler } from 'react-native';
import {Appear} from '../components/ui/appear';
import {haptic} from '../components/ui/haptics';
import {Press} from '../components/ui/press';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {PhotoLabel,SplitView} from './split-view';
import {EditHud,useHud} from './edit-hud';
import {barHeight,compareHeight,panelHeight,fit,presetSize,previewBox} from './preview-layout';
import {historyLabel} from '../i18n/copy';
import {ArrowLeft,Undo2,Redo2,Ellipsis,FlaskConical,Eye,SplitSquareHorizontal,RotateCcw,FlipHorizontal2,History,Bookmark,Heart,Copy,ClipboardPaste,Info} from 'lucide-react-native';
import {PhotoBox} from './photo-box';
import {CropGrid} from './photo-guides';
import {useChrome,type Flight} from './flight';
import {useDiscard} from './use-discard';
import Animated,{LayoutAnimationConfig} from 'react-native-reanimated';
import {dur,enterPanel,exitPanel} from '../components/ui/motion';
import {C} from '../theme/theme';
import {cropChoices} from '../camera/capture-format';
import {Edit,Photo,ColorBand,bands,bandColors,addStep,photoRecipeEdit,pastePhotoEdit,cropSize,freshEdit,type Recipe} from './model';
import {PhotoRender,original} from '../render/engine';
import {IconButton,Button,Chips,Control,Group,Row,Sheet} from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import {EditorNav,PanelTitle} from './editor-nav';
import {categoryOf,type Panel} from './editor-categories';
export type {Panel} from './editor-categories';
const exposureLabel=(v:number)=>(v/50).toFixed(2);
const lightControls:{name:string;k:NumKey}[]=[{name:'Exposición',k:'exposure'},{name:'Contraste',k:'contrast'},{name:'Altas luces',k:'highlights'},{name:'Sombras',k:'shadows'},{name:'Blancos',k:'whites'},{name:'Negros',k:'blacks'}];

export function Editor({flight,arrived=true,focused,photo,onSave,onBack,onExport,onHistory,onRecipe,onFavorite,initialPanel,recipes,onRecipes,copied,onCopy,onFace,faceFailed}:{flight?:Flight;/** False while the screen is still coming in. */arrived?:boolean;focused?:boolean;photo:Photo;onFace:(id:string)=>void;faceFailed:boolean;recipes:Recipe[];onRecipes:(recipes:Recipe[])=>void;copied:Edit|null;onCopy:(edit:Edit)=>void;onSave:(photo:Photo)=>void;onBack:()=>void;onExport:(photo:Photo)=>void;onHistory:(photo:Photo)=>void;onRecipe:(edit:Edit)=>void;onFavorite:()=>void;initialPanel?:Panel}){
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
 const [menu,setMenu]=useState(false),[details,setDetails]=useState(false);
 const window=useWindowDimensions(),insets=useSafeAreaInsets();
 const [size,setSize]=useState({width:window.width,height:window.height-insets.top-insets.bottom});const [navHeight,setNavHeight]=useState(59);
 const panelH=panelHeight(window.height),box=previewBox(size,navHeight,null);
 const chrome=useChrome(flight);
 const hud=useHud(),discard=useDiscard();
 const change=useCallback((delta:Partial<Edit>)=>update(e=>({...e,...delta})),[update]);
 const masks=useMasks({photo,edit,update,active:panel==='Máscaras'});
 const selectFilter=useCallback((filter:string)=>update(value=>({...value,filter})),[update]);
 const selectRecipe=useCallback((recipe:Recipe)=>update(value=>photoRecipeEdit(value,recipe)),[update]);

 useEffect(()=>{if(photo.face===undefined&&(panel==='Maquillaje'||panel==='Ojos'||edit.makeup||edit.eyes))onFace(photo.id);},[photo.face,photo.id,panel,edit.makeup,edit.eyes,onFace]);
 const flush=(name:string,save=onSave)=>{
  discard.forget();
  person.commit(edit);
  const current={...photo,face:person.face,edit:history.at(-1)?.edit??photo.edit,history};
  const next=addStep(current,edit,name);
  if(next===current)return next;
  setSteps(timeline(next.history));save(next);return next;
 };
 const open=(p:Panel)=>{if(p===panel)return;discard.forget();if(panel)flush(panel);setEdit(edit);setSession(panelSession(p,edit));setCompare('off');};
 // The panel leaves at once. The library renders its copy of the photo right after.
 const commit=()=>{flush(panel??'Ajustes',next=>startTransition(()=>onSave(next)));setEdit(edit);setSession(panelSession(null,edit));setCompare('off');};
 const cancel=()=>{
  const restore=person.cancel();
  setEdit(base);setSession(panelSession(null,edit));setCompare('off');
  if(edit!==base)discard.offer(()=>{restore();setEdit(edit);setSession(panelSession(panel,base));});
 };
 const savePhoto=()=>flush(panel??'Edición');
 const paste=(source:Edit)=>{discard.forget();person.commit(edit);const p=pastePhotoEdit({...photo,history,edit},source);setEdit(p.edit);setSteps(timeline(p.history));onSave(p);setSession(panelSession(null,edit));setCompare('off');};
 const back=()=>{savePhoto();onBack();};
 const navigate=useLatest((next:Panel)=>{if(next==='Filtros'&&panel==='Filtros')commit();else open(next);});
 const openPanel=useCallback((next:Panel)=>navigate.current(next),[navigate]);
 const onHardwareBack=useLatest(()=>{if(panel)commit();else back();return true;});
 useFocusEffect(useCallback(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>onHardwareBack.current());return()=>sub.remove();},[onHardwareBack]));
 const move=(direction:'undo'|'redo')=>{
  const next=travel(steps,direction);
  if(next===steps)return;
  discard.forget();
  const edit=next.history[next.history.length-1].edit;
  setSteps(next);setEdit(edit);onSave({...photo,history:next.history,edit});
  hud.show(t(direction==='undo'?'Deshacer':'Rehacer')+' · '+historyLabel((direction==='undo'?steps.history.at(-1)!:steps.redo[0]).name,t));
 };
 const undo=()=>{if(panel){draft.undo();hud.show(t('Deshacer'));}else move('undo');};
 const redoIt=()=>{if(panel){draft.redo();hud.show(t('Rehacer'));}else move('redo');};
 const crops=cropChoices(edit.crop,photo.cameraLook?.crop),geometry=cropSize(photo.width,photo.height,edit);const ratio=geometry.w/geometry.h;
 const {width:pw,height:ph}=fit(box,ratio);
 const room=previewBox(size,navHeight,panelH);
 const shrink=panel?fit(room,ratio).width/pw:1,lift=panel?(box.h-room.h)/2:0;
 const control=(k:NumKey,name:string,min=-100,max=100,format?:(v:number)=>string)=><AdjustmentSlider key={k} field={k} name={t(name)} value={edit[k]} change={change} min={min} max={max} format={format}/>;
 const cropping=panel==='Recortar'||panel==='Perspectiva';
 // Touches on the photo count over its whole frame, so tools that use them show it without the film around it.
 const placing=cropping||panel==='Máscaras'||panel==='Maquillaje'||panel==='Ojos'||panel==='Composición';
 const shownEdit=React.useMemo(()=>placing?withoutFilm(edit):edit,[placing,edit]);
 const compareOriginal=sameFilm({...original,crop:edit.crop,rotation:edit.rotation,flip:edit.flip,straighten:edit.straighten,perspective:edit.perspective},shownEdit);
 const cameraName=cameras.find(camera=>camera.id===photo.cameraLook?.profile)?.name;
 const sliderBody=(content:React.ReactNode)=><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{gap:4,paddingBottom:12}}>{content}</ScrollView>;
 function panelBody(){
  if(panel==='Fecha y texto')return <PhotoStampPanel stamp={edit.stamp} captured={captureDate(photo)} onChange={stamp=>change({stamp})}/>;
  if(panel==='Composición')return <CompositionPanel photoId={photo.id} alignment={{uri:photo.preview,aspect:photo.width/photo.height}} value={edit.composition} onChange={composition=>change({composition})} painting={painting} onPainting={setPainting} playing={playing} onPlaying={setPlaying}/>;
  if(panel==='Maquillaje'||panel==='Ojos')return <RetouchPanel panel={panel} select={person.select} face={faceFailed?'failed':person.selected} noise={edit.cleanup?.noise} layers={edit.layers} value={personRetouch(edit,person.id)} change={patch=>update(value=>setPersonRetouch(value,person.id,patch))}/>;
  if(panel==='Capas')return <LayerPanel noise={edit.cleanup?.noise} eyeSharpness={eyeSharpness(edit)} layers={edit.layers??[]} onChange={layers=>change({layers})}
   films={select=><FilmPicker photo={photo} edit={edit} label={cameraName&&t(cameraName)} onChange={(layers,id)=>{change({layers});select(id);}}/>}/>;
  if(panel==='Filtros')return <PresetGallery ready={arrived} size={presetSize(panelH)} photo={photo} edit={edit} recipes={recipes} onRecipes={onRecipes}
   onFilter={selectFilter} onRecipe={selectRecipe}
   onIntensity={intensity=>change({intensity})}/>;
  if(panel==='Luz')return sliderBody(lightControls.map(({name,k})=>control(k,name,-100,100,k==='exposure'?exposureLabel:undefined)));
  if(panel==='Color'||panel==='HSL')return sliderBody(<>{panel==='Color'?<>{control('temperature','Temperatura')}{control('tint','Matiz')}{control('vibrance','Intensidad')}{control('saturation','Saturación')}</>:<><View style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:12}}>{bands.map((b,i)=><Press scale={.88} key={b} accessibilityRole="button" accessibilityState={{selected:band===b}} hitSlop={9} accessibilityLabel={t(b)} onPress={()=>{haptic('tick');setBand(b);}} style={{width:26,height:26,borderRadius:15,borderColor:band===b?C.ink:'transparent',borderWidth:2,padding:3}}><View style={{flex:1,backgroundColor:bandColors[i],borderRadius:12}}/></Press>)}</View>{['Tono','Saturación','Luminancia'].map((n,i)=><Control key={n} name={t(n)} value={edit.hsl[band][i]} onChange={v=>{const arr=[...edit.hsl[band]] as [number,number,number];arr[i]=v;change({hsl:{...edit.hsl,[band]:arr}})}}/>)}</>}</>);
  if(panel==='Curvas')return <Curves edit={edit} set={change}/>;
  if(panel==='Detalles')return <DetailPanel edit={edit} change={change}/>;
  if(panel==='Película'||panel==='Grano'||panel==='Viñeta')return sliderBody(<>{control('grain','Grano',0)}{control('fade','Desvanecer',0)}{control('vignette','Viñeta',0)}</>);
  if(panel==='Recortar'||panel==='Perspectiva')return sliderBody(<><Chips items={crops.items} value={crops.value} onChange={label=>change({crop:crops.crop(label)})}/>{control('straighten','Enderezar',-45,45,v=>v.toFixed(0)+'°')}{control('perspective','Perspectiva',-45,45)}<View style={{flexDirection:'row',justifyContent:'space-around'}}><IconButton icon={RotateCcw} label={t('Rotar 90 grados')} onPress={()=>change({rotation:(edit.rotation+90)%360})}/><IconButton icon={FlipHorizontal2} label={t('Voltear')} onPress={()=>change({flip:!edit.flip})}/><IconButton icon={Undo2} label={t('Restablecer recorte')} onPress={()=>change({rotation:0,flip:false,crop:'Libre',straighten:0,perspective:0})}/></View></>);
  if(panel==='Máscaras')return <MaskPanel masks={masks}/>;
  return null;
 }
 const category=categoryOf(panel);
 // The mask and brush overlays use touches on the photo, so hold-to-compare stays off there.
 const previewTouch=compare!=='split'&&!masks.touching&&!(panel==='Composición'&&painting);
 const filmPanel=panel==='Grano'||panel==='Viñeta';
 return <View style={{flex:1}} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(v=>v.width===width&&v.height===height?v:{width,height});}} {...draft.touches}>
 <Animated.View style={[{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:9,height:barHeight},chrome]}><IconButton icon={ArrowLeft} label={t('Volver')} onPress={focused?onBack:back}/><View style={{flexDirection:'row',gap:3}}><IconButton haptic="tap" icon={Undo2} label={t('Deshacer')} onPress={undo} disabled={panel?!draft.canUndo:history.length<2}/><IconButton haptic="tap" icon={Redo2} label={t('Rehacer')} onPress={redoIt} disabled={panel?!draft.canRedo:!redo.length}/></View><View style={{flexDirection:'row',alignItems:'center'}}>{focused?<Button onPress={()=>onExport(savePhoto())}>{t('Listo')}</Button>:<><IconButton icon={FlaskConical} label={t('Laboratorio')} onPress={()=>{commit();setStudio(true);}}/><QuickExport savePhoto={savePhoto} options={onExport}/><IconButton icon={Ellipsis} label={t('Más opciones')} onPress={()=>setMenu(true)}/></>}</View></Animated.View>
 <View style={{flex:1}}>
 <View style={[overlay.photo,{height:box.h}]}>
 <PhotoBox width={pw} height={ph} scale={shrink} lift={lift} open={panel!==null} flight={flight}><PreviewGestures overlay={(panel==='Maquillaje'||panel==='Ojos')&&person.selected&&!holding&&compare==='off'?<FaceRings photo={photo} edit={edit} width={pw} height={ph} selected={person.selected} select={person.select}/>:null} width={pw} height={ph} shrink={shrink} enabled={previewTouch} zoomable={arrived&&!cropping} onCompare={setHolding}><LivePhoto still={!arrived} shrink={shrink} playing={playing&&panel==='Composición'&&compare==='off'} uri={photo.preview} placeholder={photo.thumb} face={person.face} maskOverlay={compare==='off'?masks.overlay:undefined} edit={compare==='before'||holding?compareOriginal:shownEdit} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></PreviewGestures>
 {(holding||compare==='before')&&<PhotoLabel text={t('Antes')}/>}
 {compare==='split'&&<SplitView width={pw} height={ph}><PhotoRender uri={photo.preview} edit={compareOriginal} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></SplitView>}
 {compare==='off'&&panel==='Composición'&&painting&&edit.composition?.kind==='double-exposure'&&edit.composition.mask&&
  <CompositionBrush edit={edit} width={pw} height={ph} sourceWidth={photo.width} sourceHeight={photo.height} onChange={composition=>change({composition})}/>}
 {compare==='off'&&cropping&&<CropGrid width={pw} height={ph}/>}
 {compare==='off'&&<MaskCanvas masks={masks} photo={photo} edit={edit} width={pw} height={ph}/>}
 </PhotoBox>
 </View>
 {panel&&<Animated.View pointerEvents="box-none" style={[overlay.bar,{bottom:panelH+6},chrome]}><Appear delay={dur.exit}>
  <View style={overlay.buttons}><IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} color={compare==='split'?C.amber:C.ink} onPress={()=>setCompare(c=>c==='split'?'off':'split')}/></View></Appear>
 </Animated.View>}
 <EditHud message={hud.message}/>
 <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill,{overflow:'hidden'},chrome]}>
 {!panel&&<Appear delay={dur.exit} style={overlay.compare}><IconButton icon={Eye} label={t('Ver original')} color={compare==='before'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='before'?'off':'before')}/><IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} color={compare==='split'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='split'?'off':'split')}/></Appear>}
 <LayoutAnimationConfig skipEntering skipExiting>{panel?<Animated.View entering={enterPanel} exiting={exitPanel} style={[overlay.panel,{height:panelH}]}><PanelTitle title={t(category?.name==='Presets'?'Estilos':category?.name??panel)} cancel={cancel} commit={commit}/>{category&&category.panels.length>1&&<View style={{paddingBottom:6}}><Chips items={[...category.panels]} value={filmPanel?'Película':panel} onChange={next=>open(next as Panel)}/></View>}<Appear key={panel} rise={10} style={{flex:1}}>{panelBody()}</Appear></Animated.View>:null}</LayoutAnimationConfig>
 </Animated.View>
 </View>
 {studio&&<Studio photo={currentPhoto} close={()=>setStudio(false)} apply={(next,name)=>{
  const result=addStep({...photo,edit,history},next,name);
  setEdit(result.edit);setSteps(timeline(result.history));onSave(result);setStudio(false);
 }}/>}
 <Animated.View style={[{backgroundColor:C.bg},chrome]} onLayout={e=>setNavHeight(e.nativeEvent.layout.height)}><EditorNav focused={focused} current={category?.name??''} open={openPanel}/></Animated.View>
 <Sheet visible={menu} title={t('Opciones de edición')} onClose={()=>setMenu(false)}><Group><Row title={photo.favorite?t('Quitar de favoritas'):t('Añadir a favoritas')} icon={Heart} onPress={()=>{onFavorite();setMenu(false);}}/><Row title={t('Copiar edición')} icon={Copy} onPress={()=>{setMenu(false);onCopy(shareableEdit(edit));hud.show(t('Edición copiada'));}}/>{copied&&<Row title={t('Pegar edición')} icon={ClipboardPaste} onPress={()=>{setMenu(false);paste(copied);}}/>}<Row title={t('Guardar como preset')} icon={Bookmark} onPress={()=>{setMenu(false);onRecipe(shareableEdit(edit));}}/><Row title={t('Detalles de la foto')} icon={Info} onPress={()=>{setMenu(false);setDetails(true);}}/><Row title={t('Historial de edición')} icon={History} onPress={()=>{setMenu(false);onHistory(savePhoto());}}/><Row title={t('Restablecer edición')} icon={RotateCcw} onPress={()=>{setMenu(false);discard.forget();person.cancel();const next=freshEdit();setEdit(next);const p=addStep({...photo,history,edit},next,'Restablecer');setSteps(timeline(p.history));onSave(p);setSession(panelSession(null,edit));setCompare('off');hud.show(t('Edición restablecida'));}}/></Group></Sheet>
 {details&&<PhotoDetails photo={currentPhoto} close={()=>setDetails(false)}/>}
 </View>
}

const overlay=StyleSheet.create({
 photo:{position:'absolute',top:0,left:0,right:0,alignItems:'center',justifyContent:'center'},
 panel:{position:'absolute',left:0,right:0,bottom:0,backgroundColor:C.bg,paddingHorizontal:17,paddingBottom:7,borderTopWidth:1,borderColor:C.line},
 compare:{position:'absolute',left:0,right:0,bottom:0,height:compareHeight,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},
 bar:{position:'absolute',right:6},
 buttons:{flexDirection:'row',borderRadius:22,backgroundColor:'#0009'},
});
