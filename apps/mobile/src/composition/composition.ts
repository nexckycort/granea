import {defaultMotion,validateMotion,wiggleMix,type PhotoMotion} from './photo-motion';
import {maskUniforms,maxMaskSegments,validateCompositionMask,type CompositionMask} from './composition-mask';

export const blendModes=['Normal','Screen','Multiply','Lighten','Darken','Add','Overlay'] as const;
export type BlendMode=typeof blendModes[number];
export type Framing={x:number;y:number;zoom:number;rotation:number};
export type Composition={
 kind:'half-frame'|'double-exposure'|'wiggle'|'parallax';
 source:{uri:string;preview:string;width:number;height:number};
 first:Framing;
 second:Framing;
 blend:BlendMode;
 opacity:number;
 swapped:boolean;
 mask?:CompositionMask;
 motion?:PhotoMotion;
};

export const defaultFraming:Framing={x:0,y:0,zoom:1,rotation:0};

export function compositionUniforms(value:Composition,width:number,height:number,firstAspect:number){
 const half=value.kind==='half-frame';
 const motion=value.motion??defaultMotion;
 const parallax=value.kind==='parallax';
 const wiggle=value.kind==='wiggle';
 const radians=motion.direction*Math.PI/180;
 const offset=Math.sin(motion.phase*Math.PI*2)*motion.strength*.0011;
 const frameAspect=half?1.5*.473/.956:firstAspect;
 const pack=(frame:Framing,sourceAspect:number)=>{
  const ratio=sourceAspect/frameAspect;
  return [Math.min(1,1/ratio)/frame.zoom,Math.min(1,ratio)/frame.zoom,frame.x,frame.y];
 };
 return {
  ...maskUniforms(value.kind==='double-exposure'?value.mask:undefined),
  depthOffset:parallax?[Math.cos(radians)*offset,Math.sin(radians)*offset]:[0,0],
  size:[width,height],
  firstFrame:pack(value.first,firstAspect),
  secondFrame:pack(value.second,value.source.width/value.source.height),
  angles:[value.first.rotation*Math.PI/180,value.second.rotation*Math.PI/180],
  compositionMode:[half?1:parallax?2:0,Number(!parallax&&value.swapped),wiggle?0:blendModes.indexOf(value.blend),wiggle?wiggleMix(motion.phase,motion.smoothness):value.opacity/100],
 };
}

export const compositionShaderSource=`
uniform shader firstImage;
uniform shader secondImage;
uniform float2 size;
uniform float4 firstFrame;
uniform float4 secondFrame;
uniform float2 angles;
uniform float4 compositionMode;
uniform float2 depthOffset;
uniform float4 maskSegments[${maxMaskSegments}];
uniform float4 maskSettings;

float brushCoverage(float2 uv){
 if(maskSettings.w==0.)return 1.;
 float2 aspect=size/min(size.x,size.y);
 float coverage=0.;
 for(int i=0;i<${maxMaskSegments};++i){
  if(float(i)>=maskSettings.x)break;
  float2 a=maskSegments[i].xy*aspect;
  float2 b=maskSegments[i].zw*aspect;
  float2 delta=b-a;
  float2 p=uv*aspect-a;
  float closest=clamp(dot(p,delta)/max(dot(delta,delta),.000001),0.,1.);
  float distanceToStroke=length(p-delta*closest);
  float inner=maskSettings.y*(1.-max(maskSettings.z,.001));
  coverage=max(coverage,1.-smoothstep(inner,maskSettings.y,distanceToStroke));
 }
 return maskSettings.w<0.?1.-coverage:coverage;
}

float2 framePosition(float2 uv,float4 frame,float angle){
 float2 q=(uv-.5)*frame.xy;
 float s=sin(angle), c=cos(angle);
 return clamp(float2(q.x*c-q.y*s,q.x*s+q.y*c)+.5+frame.zw,0.,1.)*size;
}

half4 main(float2 p){
 float2 uv=p/size;
 bool swapped=compositionMode.y>0.;
 if(compositionMode.x==2.){
  float3 map=secondImage.eval(uv*size).rgb;
  float depth=dot(map,float3(.2126,.7152,.0722));
  float2 inset=.5+(uv-.5)*.88;
  float2 displaced=inset+depthOffset*(depth-.5);
  return firstImage.eval(framePosition(displaced,firstFrame,angles.x));
 }
 if(compositionMode.x>0.){
  if(uv.y<.022 || uv.y>.978 || uv.x<.018 || uv.x>.982 || abs(uv.x-.5)<.009)
   return half4(.09,.077,.063,1.);
  bool right=uv.x>.5;
  uv=float2((uv.x-(right?.509:.018))/.473,(uv.y-.022)/.956);
  if(right!=swapped)return secondImage.eval(framePosition(uv,secondFrame,angles.y));
  return firstImage.eval(framePosition(uv,firstFrame,angles.x));
 }
 half4 original=firstImage.eval(framePosition(uv,firstFrame,angles.x));
 half4 secondary=secondImage.eval(framePosition(uv,secondFrame,angles.y));
 half4 a=swapped?secondary:original;
 half4 b=swapped?original:secondary;
 float3 base=a.rgb/max(a.a,.0001);
 float3 top=b.rgb/max(b.a,.0001);
 float3 mixed=top;
 if(compositionMode.z==1.)mixed=1.-(1.-base)*(1.-top);
 else if(compositionMode.z==2.)mixed=base*top;
 else if(compositionMode.z==3.)mixed=max(base,top);
 else if(compositionMode.z==4.)mixed=min(base,top);
 else if(compositionMode.z==5.)mixed=min(base+top,1.);
 else if(compositionMode.z==6.)mixed=mix(2.*base*top,1.-2.*(1.-base)*(1.-top),step(.5,base));
 float alpha=b.a*compositionMode.w*brushCoverage(uv);
 float3 overlap=mix(top,mixed,a.a);
 return half4(overlap*alpha+a.rgb*(1.-alpha),alpha+a.a*(1.-alpha));
}
`;

export function validateComposition(value:unknown):Composition|undefined{
 if(typeof value!=='object'||value===null)return;
 const item=value as Record<string,unknown>;
 if(item.kind!=='half-frame'&&item.kind!=='double-exposure'&&item.kind!=='wiggle'&&item.kind!=='parallax')return;
 if(typeof item.source!=='object'||item.source===null)return;
 const {uri,preview,width,height}=item.source as Record<string,unknown>;
 if(typeof uri!=='string'||!uri||typeof preview!=='string'||!preview||
  typeof width!=='number'||!Number.isFinite(width)||width<=0||
  typeof height!=='number'||!Number.isFinite(height)||height<=0)return;
 const number=(value:unknown,min:number,max:number,fallback:number)=>
  typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
 const frame=(value:unknown):Framing=>{
  if(typeof value!=='object'||value===null)return defaultFraming;
  const {x,y,zoom,rotation}=value as Record<string,unknown>;
  return {x:number(x,-.5,.5,0),y:number(y,-.5,.5,0),zoom:number(zoom,1,3,1),rotation:number(rotation,-180,180,0)};
 };
 return {
  kind:item.kind,source:{uri,preview,width,height},
  first:frame(item.first),second:frame(item.second),
  blend:blendModes.find(blend=>blend===item.blend)??'Normal',
  opacity:number(item.opacity,0,100,65),swapped:item.swapped===true,
  ...(item.motion===undefined?{}:{motion:validateMotion(item.motion)}),
  ...(item.mask===undefined?{}:{mask:validateCompositionMask(item.mask)}),
 };
}
