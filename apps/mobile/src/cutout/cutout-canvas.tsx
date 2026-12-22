import {useMemo,useRef,useState} from 'react';
import {StyleSheet,View,type GestureResponderEvent} from 'react-native';
import {Canvas,Circle,Fill,FilterMode,Group,Image,ImageShader,MipmapMode,Points,Rect,Shader,Skia,type SkImage} from '@shopify/react-native-skia';
import {clamp} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {includes,type Point,type Stroke,type Target} from './cutout-model';
import {cutoutEffect,type Workspace} from './cutout-engine';
import {cutoutUniforms,type Look,type Size} from './cutout-shader';

type View2D={scale:number;x:number;y:number};
export type Tool={kind:'point'|'brush';add:boolean;size:number};
export type Behind={kind:'none'}|{kind:'color';color:string}|{kind:'image';image:SkImage|null};
const nearest={filter:FilterMode.Nearest,mipmap:MipmapMode.None};
const linear={filter:FilterMode.Linear,mipmap:MipmapMode.None};
const home:View2D={scale:1,x:0,y:0};

let checker:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function checkerEffect(){
 checker??=Skia.RuntimeEffect.Make('half4 main(float2 p){float2 c=floor(p/9.);return half4(half3(mod(c.x+c.y,2.)<1.?.3:.38),1.);}');
 return checker;
}

function Backing({behind,width,height}:Size&{behind:Behind}){
 if(behind.kind==='color')return <Fill color={behind.color}/>;
 if(behind.kind==='image')return behind.image?<Image image={behind.image} fit="cover" x={0} y={0} width={width} height={height}/>:null;
 const source=checkerEffect();
 return source?<Fill><Shader source={source}/></Fill>:null;
}

type Gesture={kind:'draw';path:number[];x:number;y:number;moved:boolean}|{kind:'zoom';distance:number;x:number;y:number;from:View2D};

/** One finger marks the mask, two fingers zoom and pan. */
export function CutoutCanvas({workspace,mask,brush,look,behind,points,target,tool,width,height,onPoint,onStroke}:Size&{
 workspace:Workspace;mask:SkImage;brush:SkImage;look:Look;behind:Behind;points:readonly Point[];target:Target;tool:Tool|null;
 onPoint:(point:Point,reach:{x:number;y:number})=>void;onStroke:(stroke:Stroke)=>void;
}){
 const t=useTranslation();
 const [view,setView]=useState(home);
 const [live,setLive]=useState<number[]>([]);
 const gesture=useRef<Gesture|null>(null);
 const {raster,photo,guide}=workspace;
 const uniforms=useMemo(()=>cutoutUniforms(look,{width,height},raster,{width:brush.width(),height:brush.height()}),[look,width,height,raster,brush]);
 const place=(x:number,y:number)=>[clamp((x-view.x)/view.scale/width,0,1),clamp((y-view.y)/view.scale/height,0,1)];

 function touch(event:GestureResponderEvent){
  const {touches,pageX,pageY,locationX,locationY}=event.nativeEvent;
  // Only the first touch is guaranteed to report coordinates local to this view.
  const left=pageX-locationX,top=pageY-locationY;
  const [a,b]=touches;
  return {x:locationX,y:locationY,pinch:a&&b?{x:(a.pageX+b.pageX)/2-left,y:(a.pageY+b.pageY)/2-top,distance:Math.max(1,Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY))}:null};
 }
 function move(event:GestureResponderEvent){
  const {x,y,pinch}=touch(event),active=gesture.current;
  if(pinch){
   if(active?.kind!=='zoom'){
    gesture.current={kind:'zoom',...pinch,from:view};
    setLive([]);
    return;
   }
   const scale=clamp(active.from.scale*pinch.distance/active.distance,1,8),ratio=scale/active.from.scale;
   setView({
    scale,
    x:clamp(pinch.x-(active.x-active.from.x)*ratio,width*(1-scale),0),
    y:clamp(pinch.y-(active.y-active.from.y)*ratio,height*(1-scale),0),
   });
   return;
  }
  if(active?.kind!=='draw')return;
  if(Math.hypot(x-active.x,y-active.y)>8)active.moved=true;
  if(tool?.kind!=='brush')return;
  const [px,py]=place(x,y),path=active.path;
  const step=Math.hypot((px-path[path.length-2])*width,(py-path[path.length-1])*height)*view.scale;
  if(step<3)return;
  path.push(px,py);
  setLive([...path]);
 }
 function end(){
  const active=gesture.current;
  gesture.current=null;
  setLive([]);
  if(active?.kind!=='draw'||!tool)return;
  const include=includes(target,tool.add);
  if(tool.kind==='brush')onStroke({path:active.path,size:tool.size/view.scale,include});
  else if(!active.moved)onPoint({x:active.path[0],y:active.path[1],include},{x:22/view.scale/width,y:22/view.scale/height});
 }
 const full={x:0,y:0,width,height,fit:'fill',tx:'clamp',ty:'clamp'} as const;
 const texture=(image:SkImage)=>({...full,image,width:image.width(),height:image.height()});
 const transform=[{translateX:view.x},{translateY:view.y},{scale:view.scale}];
 const vectors=Array.from({length:live.length/2},(_,i)=>({x:live[i*2]*width,y:live[i*2+1]*height}));
 const diameter=tool?tool.size/view.scale*Math.max(width,height):0;
 const liveColor=tool?.add?C.amber:C.danger;
 return <View style={{width,height,overflow:'hidden'}}>
  <Canvas style={{width,height}} pointerEvents="none">
   <Group transform={transform}>
    <Backing behind={behind} width={width} height={height}/>
    <Rect x={0} y={0} width={width} height={height}>
     <Shader source={cutoutEffect()} uniforms={uniforms}>
      <ImageShader {...full} image={photo} sampling={linear}/>
      <ImageShader {...texture(mask)} sampling={nearest}/>
      <ImageShader {...texture(guide)} sampling={nearest}/>
      <ImageShader {...texture(brush)} sampling={linear}/>
     </Shader>
    </Rect>
    {vectors.length===1?<Circle cx={vectors[0].x} cy={vectors[0].y} r={diameter/2} color={liveColor} opacity={.6}/>
     :vectors.length>1?<Points points={vectors} mode="polygon" style="stroke" strokeWidth={diameter} strokeCap="round" strokeJoin="round" color={liveColor} opacity={.6}/>:null}
    {look.overlay?points.map(point=><Group key={point.x+','+point.y+','+String(point.include)} transform={[{translateX:point.x*width},{translateY:point.y*height},{scale:1/view.scale}]}>
     <Circle cx={0} cy={0} r={9} color={C.black}/>
     <Circle cx={0} cy={0} r={7} color={point.include===includes(target,true)?C.amber:C.danger}/>
     <Rect x={-4} y={-1} width={8} height={2} color={C.black}/>
     {point.include===includes(target,true)?<Rect x={-1} y={-4} width={2} height={8} color={C.black}/>:null}
    </Group>):null}
   </Group>
  </Canvas>
  <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={t(tool?'Toca o pinta para corregir la máscara. Pellizca para ampliar.':'Vista previa del recorte')}
   onStartShouldSetResponder={()=>true}
   onResponderTerminationRequest={()=>false}
   onResponderGrant={event=>{
    const {x,y}=touch(event),path=place(x,y);
    gesture.current={kind:'draw',path,x,y,moved:false};
    if(tool?.kind==='brush')setLive(path);
   }}
   onResponderMove={move}
   onResponderRelease={end}
   onResponderTerminate={()=>{gesture.current=null;setLive([]);}}/>
 </View>;
}
