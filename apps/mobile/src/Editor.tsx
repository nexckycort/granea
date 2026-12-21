import {PreviewGestures} from './PreviewGestures';
import {PresetGallery} from './PresetGallery';
import {MotionPhotoPreview} from './MotionPhotoPreview';
import {PhotoStampPanel} from './PhotoStampPanel';
import {CompositionBrush} from './CompositionBrush';
import {CompositionPanel} from './CompositionPanel';
import {LayerPanel} from './LayerPanel';
import {MakeupPanel} from './MakeupPanel';
import React,{useCallback,useEffect,useState} from 'react';
import {useLatest} from './useLatest';
import {View,Pressable,ScrollView,StyleSheet ,useWindowDimensions,Alert,BackHandler} from 'react-native';
import {Aperture,Crop,Film,Layers,Palette,Sparkles,ArrowLeft,Undo2,Redo2,Ellipsis,Check,X,Circle,ChartSpline,ScanLine,Eye,SplitSquareHorizontal,RotateCcw,FlipHorizontal2,Sun,Contrast,CloudSun,CloudMoon,Square,SquareDashed,Droplets,Frame,Scan,Triangle,Focus,Brush,Target,History,Bookmark,Heart,Copy,ClipboardPaste,Smile,type LucideIcon} from 'lucide-react-native';
import Svg,{Line,Polyline,Circle as Dot,Rect as SvgRect} from 'react-native-svg';
import {C} from './theme';
import {Edit,Photo,Channel,ColorBand,Mask,bands,bandColors,addStep,photoRecipeEdit,pastePhotoEdit,cropSize,freshEdit,clamp,type Recipe} from './model';
import {PhotoRender,original} from './engine';
import {Txt,IconButton,Button,Segments,Chips,Control,Group,Row,Sheet,TabBar,s} from './ui';
import { useTranslation } from './localization/LanguageProvider';
import {categories,categoryOf,type Panel} from './editorCategories';
export type {Panel} from './editorCategories';
type NumKey={ [K in keyof Edit]-?:Edit[K] extends number?K:never}[keyof Edit];
const lightControls:{name:string;k:NumKey;icon:LucideIcon}[]=[{name:'Exposición',k:'exposure',icon:Sun},{name:'Contraste',k:'contrast',icon:Contrast},{name:'Altas luces',k:'highlights',icon:CloudSun},{name:'Sombras',k:'shadows',icon:CloudMoon},{name:'Blancos',k:'whites',icon:Square},{name:'Negros',k:'blacks',icon:SquareDashed}];
const categoryIcons=[Aperture,Sun,Palette,Film,Sparkles,Smile,Layers,Crop];
function Curves({edit,set}:{edit:Edit;set:(value:Partial<Edit>)=>void}){
 const t = useTranslation();
 const [channel,setChannel]=useState<Channel>('RGB');
 const [active,setActive]=useState(2);const [width,setWidth]=useState(280);
 const height=165; const values=edit.curves[channel];
 const data=values.map((v,i)=>[i*(width-12)/4+6,height-6-v*(height-12)]);
 const change=(v:number,i=active)=>{const next=[...values];next[i]=clamp(v,0,1);set({curves:{...edit.curves,[channel]:next}})};
 const color=channel==='R'?'#C65B54':channel==='G'?'#78A66B':channel==='B'?'#6694CF':C.sand;
 return <View style={{gap:12}}><Segments items={['RGB','R','G','B']} value={channel} onChange={setChannel}/><View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height,backgroundColor:'#131312',borderWidth:1,borderColor:C.line,borderRadius:5,overflow:'hidden'}} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderGrant={e=>{const i=clamp(Math.round((e.nativeEvent.locationX-6)/(width-12)*4),0,4);setActive(i);change((height-6-e.nativeEvent.locationY)/(height-12),i)}} onResponderMove={e=>change((height-6-e.nativeEvent.locationY)/(height-12))}><Svg width={width} height={height} pointerEvents="none">{[0,1,2,3,4].map(i=><React.Fragment key={i}><Line x1={6+i*(width-12)/4} y1={0} x2={6+i*(width-12)/4} y2={height} stroke={C.line}/><Line x1={0} y1={6+i*(height-12)/4} x2={width} y2={6+i*(height-12)/4} stroke={C.line}/></React.Fragment>)}<Line x1={6} y1={height-6} x2={width-6} y2={6} stroke={C.faint} strokeDasharray="4 4"/><Polyline points={data.map(d=>d.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={1.8}/>{data.map(([x,y],i)=><Dot key={i} cx={x} cy={y} r={active===i?5.5:4} fill={C.ink}/>)}</Svg></View><View style={{flexDirection:'row',gap:8}}>{[[0,.25,.5,.75,1],[.04,.18,.5,.85,.98],[.1,.32,.53,.73,.93]].map((curve,i)=><Pressable key={i} onPress={()=>set({curves:{...edit.curves,[channel]:curve}})} style={{flex:1,padding:10,backgroundColor:C.raised,borderRadius:8,alignItems:'center'}}><ChartSpline color={C.sand} size={18}/><Txt size={10} color={C.muted}>{t(['Lineal','Contraste','Suave'][i])}</Txt></Pressable>)}</View></View>;
}
export function Editor({photo,onSave,onBack,onExport,onHistory,onRecipe,onFavorite,initialPanel,recipes,copied,onCopy,onFace,faceFailed}:{photo:Photo;onFace:(id:string)=>void;faceFailed:boolean;recipes:Recipe[];copied:Edit|null;onCopy:(edit:Edit)=>void;onSave:(photo:Photo)=>void;onBack:()=>void;onExport:(photo:Photo)=>void;onHistory:(photo:Photo)=>void;onRecipe:(edit:Edit)=>void;onFavorite:()=>void;initialPanel?:Panel}){
 const t = useTranslation();
 const [edit,setEdit]=useState(photo.edit);const [panel,setPanel]=useState<Panel>(initialPanel??null);const [base,setBase]=useState(photo.edit);
 const [history,setHistory]=useState(photo.history);const [redo,setRedo]=useState<typeof history>([]);
 const [holding,setHolding]=useState(false);
 const [playing,setPlaying]=useState(false);
 const [painting,setPainting]=useState(false);
 const [band,setBand]=useState<ColorBand>('Rojo');const [compare,setCompare]=useState<'off'|'before'|'split'>('off');const [divider,setDivider]=useState(.5);
 const [menu,setMenu]=useState(false);const [previewBox,setBox]=useState({w:320,h:420});
 const {height:screenH}=useWindowDimensions();
 const change=(delta:Partial<Edit>)=>setEdit(e=>({...e,...delta}));
 const selectFilter=useCallback((filter:string)=>setEdit(value=>({...value,filter})),[]);
 const selectRecipe=useCallback((recipe:Recipe)=>setEdit(value=>photoRecipeEdit(value,recipe)),[]);

 useEffect(()=>{if(photo.face===undefined&&(panel==='Maquillaje'||edit.makeup))onFace(photo.id);},[photo.face,photo.id,panel,edit.makeup,onFace]);
 const flush=(name:string)=>{
  const current={...photo,edit:history.at(-1)?.edit??photo.edit,history};
  const next=addStep(current,edit,name);
  if(next===current)return next;
  setHistory(next.history);setRedo([]);onSave(next);return next;
 };
 const open=(p:Panel)=>{if(p===panel)return;setPainting(false);setPlaying(false);if(panel)flush(panel);setBase(edit);setPanel(p);setCompare('off');};
 const commit=()=>{setPlaying(false);flush(panel??'Ajustes');setPanel(null);};
 const cancel=()=>{setPlaying(false);setEdit(base);setPanel(null);};
 const savePhoto=()=>flush(panel??'Edición');
 const paste=(source:Edit)=>{const p=pastePhotoEdit({...photo,history,edit},source);setEdit(p.edit);setHistory(p.history);setRedo([]);onSave(p);setPanel(null);};
 const back=()=>{savePhoto();onBack();};
 const onHardwareBack=useLatest(()=>{if(panel)cancel();else back();return true;});
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>onHardwareBack.current());return()=>sub.remove();},[onHardwareBack]);
 const undo=()=>{if(panel){setEdit(base);return;}if(history.length<2)return;const previous=history.slice(0,-1);setRedo(r=>[history[history.length-1],...r]);setHistory(previous);setEdit(previous[previous.length-1].edit);onSave({...photo,history:previous,edit:previous[previous.length-1].edit});};
 const redoIt=()=>{if(!redo.length||panel)return;const [next,...rest]=redo;const h=[...history,next];setRedo(rest);setHistory(h);setEdit(next.edit);onSave({...photo,history:h,edit:next.edit});};
 const geometry=cropSize(photo.width,photo.height,edit);const ratio=geometry.w/geometry.h;
 const pw=Math.max(1,Math.min(previewBox.w,previewBox.h*ratio));const ph=pw/ratio;
 const control=(k:NumKey,name:string,icon?:LucideIcon,min=-100,max=100,format?:(v:number)=>string)=><Control key={k} name={t(name)} value={edit[k]} onChange={v=>change({[k]:v})} min={min} max={max} icon={icon} format={format}/>;
 const createMask=(type:Mask['type'])=>change({mask:{type,x:.5,y:.5,radius:.35,exposure:0,contrast:0,saturation:0,invert:false}});
 const mask=edit.mask;
 const compareOriginal={...original,crop:edit.crop,rotation:edit.rotation,flip:edit.flip,straighten:edit.straighten,perspective:edit.perspective};
 const sliderBody=(content:React.ReactNode)=><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{gap:4,paddingBottom:12}}>{content}</ScrollView>;
 function panelBody(){
  if(panel==='Fecha y texto')return <PhotoStampPanel stamp={edit.stamp} captured={photo.created} onChange={stamp=>change({stamp})}/>;
  if(panel==='Composición')return <CompositionPanel photoId={photo.id} alignment={{uri:photo.preview,aspect:photo.width/photo.height}} value={edit.composition} onChange={composition=>change({composition})} painting={painting} onPainting={setPainting} playing={playing} onPlaying={setPlaying}/>;
  if(panel==='Maquillaje')return <MakeupPanel face={faceFailed?'failed':photo.face} value={edit.makeup} onChange={makeup=>change({makeup})}/>;
  if(panel==='Capas')return <LayerPanel layers={edit.layers??[]} onChange={layers=>change({layers})}/>;
  if(panel==='Filtros')return <PresetGallery photo={photo} edit={edit} recipes={recipes}
   onFilter={selectFilter} onRecipe={selectRecipe}
   onIntensity={intensity=>change({intensity})}/>;
  if(panel==='Luz')return sliderBody(lightControls.map(({name,k,icon})=>control(k,name,icon,-100,100,k==='exposure'?v=>(v/50).toFixed(2):undefined)));
  if(panel==='Color'||panel==='HSL')return sliderBody(<>{panel==='Color'?<>{control('temperature','Temperatura')}{control('tint','Matiz')}{control('vibrance','Intensidad')}{control('saturation','Saturación')}</>:<><View style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:12}}>{bands.map((b,i)=><Pressable key={b} accessibilityLabel={t(b)} onPress={()=>setBand(b)} style={{width:26,height:26,borderRadius:15,borderColor:band===b?C.ink:'transparent',borderWidth:2,padding:3}}><View style={{flex:1,backgroundColor:bandColors[i],borderRadius:12}}/></Pressable>)}</View>{['Tono','Saturación','Luminancia'].map((n,i)=><Control key={n} name={t(n)} value={edit.hsl[band][i]} onChange={v=>{const arr=[...edit.hsl[band]] as [number,number,number];arr[i]=v;change({hsl:{...edit.hsl,[band]:arr}})}}/>)}</>}</>);
  if(panel==='Curvas')return sliderBody(<Curves edit={edit} set={change}/>);
  if(panel==='Detalles')return sliderBody(<>{control('clarity','Claridad',Focus)}{control('sharpness','Nitidez',Triangle,0)}{control('blur','Desenfoque',Droplets,0)}</>);
  if(panel==='Película'||panel==='Grano'||panel==='Viñeta')return sliderBody(<>{control('grain','Grano',Circle,0)}{control('fade','Desvanecer',Scan,0)}{control('vignette','Viñeta',Frame,0)}</>);
  if(panel==='Recortar'||panel==='Perspectiva')return sliderBody(<><Chips items={['Libre','1:1','4:5','3:4','9:16','16:9','3:2']} value={edit.crop} onChange={crop=>change({crop})}/>{control('straighten','Enderezar',undefined,-45,45,v=>v.toFixed(0)+'°')}{control('perspective','Perspectiva',undefined,-45,45)}<View style={{flexDirection:'row',justifyContent:'space-around'}}><IconButton icon={RotateCcw} label={t('Rotar 90 grados')} onPress={()=>change({rotation:(edit.rotation+90)%360})}/><IconButton icon={FlipHorizontal2} label={t('Voltear')} onPress={()=>change({flip:!edit.flip})}/><IconButton icon={Undo2} label={t('Restablecer recorte')} onPress={()=>change({rotation:0,flip:false,crop:'Libre',straighten:0,perspective:0})}/></View></>);
  if(panel==='Máscaras')return sliderBody(<>{!mask?<Group><Row title="Radial" icon={Target} onPress={()=>createMask('Radial')}/><Row title={t('Degradado')} icon={ScanLine} onPress={()=>createMask('Degradado')}/><Row title={t('Pincel circular')} icon={Brush} onPress={()=>createMask('Pincel')}/></Group>:<><Chips items={['Radial','Degradado','Pincel']} value={mask.type} onChange={type=>change({mask:{...mask,type}})}/><Txt size={12} color={C.muted}>{t('Toca la foto para mover la máscara.')}</Txt><Control name={t('Tamaño')} min={10} max={95} value={mask.radius*100} onChange={v=>change({mask:{...mask,radius:v/100}})}/>{(['exposure','contrast','saturation'] as const).map((k,i)=><Control key={k} name={t(['Exposición','Contraste','Saturación'][i])} value={mask[k]} onChange={v=>change({mask:{...mask,[k]:v}})}/>)}<View style={{flexDirection:'row',gap:10}}><Button secondary style={{flex:1}} onPress={()=>change({mask:{...mask,invert:!mask.invert}})}>{mask.invert?t('Invertida'):t('Invertir')}</Button><Button secondary style={{flex:1}} onPress={()=>change({mask:null})}>{t('Eliminar')}</Button></View></>}</>);
  return null;
 }
 const category=categoryOf(panel);
 const cropping=panel==='Recortar'||panel==='Perspectiva';
 // The mask and brush overlays use touches on the photo, so hold-to-compare stays off there.
 const previewTouch=compare!=='split'&&!(panel==='Máscaras'&&mask)&&!(panel==='Composición'&&painting);
 const filmPanel=panel==='Grano'||panel==='Viñeta';
 const panelMax=Math.min(screenH*.48,panel==='Filtros'?280:395);
 return <View style={s.screen}>
 <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:9,height:52}}><IconButton icon={ArrowLeft} label={t('Volver')} onPress={back}/><View style={{flexDirection:'row',gap:3}}><IconButton icon={Undo2} label={t('Deshacer')} onPress={undo} disabled={!panel&&history.length<2}/><IconButton icon={Redo2} label={t('Rehacer')} onPress={redoIt} disabled={!redo.length||!!panel}/></View><View style={{flexDirection:'row',alignItems:'center'}}><Pressable onPress={()=>onExport(savePhoto())} style={{backgroundColor:C.sand,borderRadius:13,paddingHorizontal:12,paddingVertical:8}}><Txt size={12} weight="600" color={C.black}>{t('Exportar')}</Txt></Pressable><IconButton icon={Ellipsis} label={t('Más opciones')} onPress={()=>setMenu(true)}/></View></View>
 <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#111110',marginHorizontal:panel?0:9,overflow:'hidden'}} onLayout={e=>setBox({w:e.nativeEvent.layout.width,h:e.nativeEvent.layout.height})}>
 <View style={{width:pw,height:ph,overflow:'hidden',borderRadius:4,backgroundColor:C.surface}}><PreviewGestures width={pw} height={ph} enabled={previewTouch} zoomable={!cropping} onCompare={setHolding}><MotionPhotoPreview playing={playing&&panel==='Composición'&&compare==='off'} uri={photo.preview} face={photo.face} edit={compare==='before'||holding?compareOriginal:edit} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></PreviewGestures>
 {(holding||compare==='before')&&<View pointerEvents="none" style={{position:'absolute',top:10,left:10,backgroundColor:'#0009',padding:6,borderRadius:6}}><Txt size={10}>{t('Antes')}</Txt></View>}
 {compare==='split'&&<><View style={{position:'absolute',left:0,top:0,width:pw*divider,height:ph,overflow:'hidden'}}><PhotoRender uri={photo.preview} edit={compareOriginal} width={pw} height={ph} sourceW={photo.width} sourceH={photo.height}/></View><View style={{position:'absolute',top:0,bottom:0,left:pw*divider,width:1,backgroundColor:C.ink}}/><View style={{position:'absolute',top:10,left:10,backgroundColor:'#0009',padding:6,borderRadius:6}}><Txt size={10}>{t('Antes')}</Txt></View><View style={{position:'absolute',top:10,right:10,backgroundColor:'#0009',padding:6,borderRadius:6}}><Txt size={10}>{t('Después')}</Txt></View><View style={StyleSheet.absoluteFill} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderMove={e=>setDivider(clamp(e.nativeEvent.locationX/pw,.05,.95))} onResponderGrant={e=>setDivider(clamp(e.nativeEvent.locationX/pw,.05,.95))}/></>}
 {panel==='Composición'&&painting&&edit.composition?.kind==='double-exposure'&&edit.composition.mask&&
  <CompositionBrush edit={edit} width={pw} height={ph} sourceWidth={photo.width} sourceHeight={photo.height} onChange={composition=>change({composition})}/>}
 {(panel==='Recortar'||panel==='Perspectiva')&&<Svg width={pw} height={ph} style={StyleSheet.absoluteFill} pointerEvents="none"><SvgRect x={1} y={1} width={pw-2} height={ph-2} stroke={C.ink} fill="transparent" strokeWidth={1.5}/>{[1,2].map(i=><React.Fragment key={i}><Line x1={pw*i/3} y1={0} x2={pw*i/3} y2={ph} stroke="#ffffff80"/><Line x1={0} y1={ph*i/3} x2={pw} y2={ph*i/3} stroke="#ffffff80"/></React.Fragment>)}</Svg>}
 {panel==='Máscaras'&&mask&&<><Svg width={pw} height={ph} style={StyleSheet.absoluteFill} pointerEvents="none">{mask.type==='Degradado'?<><Line x1={0} y1={ph*mask.y} x2={pw} y2={ph*mask.y} stroke={C.ink} strokeWidth={2}/><Line x1={0} y1={ph*(mask.y-mask.radius)} x2={pw} y2={ph*(mask.y-mask.radius)} stroke="#ffffff80"/></>:<Dot cx={mask.x*pw} cy={mask.y*ph} r={mask.radius*ph} fill="#ffffff08" stroke={C.ink} strokeWidth={1.2}/>}<Dot cx={mask.x*pw} cy={mask.y*ph} r={5} fill={C.ink}/></Svg><View style={StyleSheet.absoluteFill} onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true} onResponderGrant={e=>change({mask:{...mask,x:clamp(e.nativeEvent.locationX/pw,0,1),y:clamp(e.nativeEvent.locationY/ph,0,1)}})} onResponderMove={e=>change({mask:{...mask,x:clamp(e.nativeEvent.locationX/pw,0,1),y:clamp(e.nativeEvent.locationY/ph,0,1)}})}/></>}
 </View></View>
 {panel?<View style={{backgroundColor:C.panel,borderTopLeftRadius:18,borderTopRightRadius:18,paddingHorizontal:17,paddingBottom:7,maxHeight:panelMax,borderTopWidth:1,borderColor:C.line}}><View style={{height:48,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><IconButton icon={X} label={t('Cancelar ajustes')} onPress={cancel}/><Txt weight="600" size={16}>{t(category?.name??panel)}</Txt><IconButton icon={Check} label={t('Aplicar ajustes')} onPress={commit}/></View>{category&&category.panels.length>1&&<View style={{paddingBottom:6}}><Chips items={[...category.panels]} value={filmPanel?'Película':panel} onChange={next=>open(next as Panel)}/></View>}{panelBody()}</View>:<View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingVertical:5}}><IconButton icon={Eye} label={t('Ver original')} color={compare==='before'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='before'?'off':'before')}/><IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} color={compare==='split'?C.sand:C.muted} onPress={()=>setCompare(c=>c==='split'?'off':'split')}/></View>}
 <TabBar active={category?.name??''} items={categories.map((item,index)=>({name:item.name,icon:categoryIcons[index]}))} onChange={name=>{const next=categories.find(item=>item.name===name);if(next&&next!==category)open(next.panels[0]);}}/>
 <Sheet visible={menu} title={t('Opciones de edición')} onClose={()=>setMenu(false)}><Group><Row title={photo.favorite?t('Quitar de favoritas'):t('Añadir a favoritas')} icon={Heart} onPress={()=>{onFavorite();setMenu(false);}}/><Row title={t('Copiar edición')} icon={Copy} onPress={()=>{setMenu(false);onCopy(edit);}}/>{copied&&<Row title={t('Pegar edición')} icon={ClipboardPaste} onPress={()=>{setMenu(false);paste(copied);}}/>}<Row title={t('Guardar como preset')} icon={Bookmark} onPress={()=>{setMenu(false);onRecipe(edit);}}/><Row title={t('Historial de edición')} icon={History} onPress={()=>{setMenu(false);onHistory(savePhoto());}}/><Row title={t('Restablecer edición')} icon={RotateCcw} onPress={()=>{setMenu(false);Alert.alert(t('Restablecer edición'),t('Se creará un nuevo estado sin ajustes.'),[{text:t('Cancelar')},{text:t('Restablecer'),onPress:()=>{const next=freshEdit();setEdit(next);const p=addStep({...photo,history,edit},next,'Restablecer');setHistory(p.history);setRedo([]);onSave(p);setPanel(null);}}]);}}/></Group></Sheet>
 </View>
}
