import type {Face} from './face';
import type {EyeEdit} from './eye-tools';
import type {FaceReader} from './face-table';
import {colorChannels} from './makeup';
import type {MakeupGeometry} from './makeup-geometry';

/** Work in height units so a circular iris stays circular on portrait and landscape photos. */
export function eyeUniforms(face:Face,aspect:number,geometry:MakeupGeometry,edit?:EyeEdit){
 const {axis,down}=geometry;
 const circles=face.eyes.flatMap((eye,i)=>{
  const xs:number[]=[],ys:number[]=[];
  for(let j=0;j<eye.length;j+=2){
   const x=eye[j]!*aspect,y=eye[j+1]!;
   xs.push(x*axis[0]!+y*axis[1]!);
   ys.push(x*down[0]!+y*down[1]!);
  }
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const width=right-left,height=bottom-top;
  const iris=face.irises?.[i];
  const center=iris??face.pupils?.[i];
  const u=(left+right)/2,v=(top+bottom)/2;
  let x=u*axis[0]!+v*down[0]!,y=u*axis[1]!+v*down[1]!;
  // Vision gives the pupil centre only. Older photos may have just the eyelid contour.
  let radius=width*.21;
  if(center){
   const cx=center[0]!*aspect,cy=center[1]!;
   if(Math.hypot(cx-x,cy-y)<width*.48){
    x=cx;y=cy;
    if(iris){
     let sum=0;
     for(let k=2;k<10;k+=2)sum+=Math.hypot(iris[k]!*aspect-x,iris[k+1]!-y);
     radius=Math.min(width*.32,Math.max(width*.13,sum/4));
    }
   }
  }
  return [x,y,Math.max(radius,.00001),width>0?Math.min(1,Math.max(0,(height/width-.08)/.1)):0];
 });
 return {irises:circles,lens:edit?[...colorChannels(edit.color),edit.lens/100]:[0,0,0,0],
  eyeAdjust:edit?[edit.brightness/100,edit.sharpness/100,edit.whites/100,edit.catchlight/100]:[0,0,0,0]};
}

const eyeUniformSource=`
uniform float4 irises[2];
uniform float4 lens;
uniform float4 eyeAdjust;`;

export const eyeShader=(read:FaceReader)=>`${read.parameter?'':eyeUniformSource}
float3 retouchEye(float3 c,float2 p,float2 q,float sd,float4 iris${read.parameter}){
${read.load('axis','down','lens','eyeAdjust')} float mask=iris.w*(1.-smoothstep(-iris.z*.14,0.,sd));
 if(mask<=0.)return c;
 float2 delta=(q-iris.xy)/iris.z;
 float r=length(delta);
 float y=luma(c);
 float ring=smoothstep(.31,.46,r)*(1.-smoothstep(.84,1.,r));
 float3 result=c;
 if(ring>0.){
  float3 tint=lens.rgb*((.14+1.16*y)/(.45+luma(lens.rgb)));
  result=mix(result,tint,lens.a*ring*(1.-smoothstep(.68,.94,y)));
  result+=eyeAdjust.x*ring*.38*(1.-result);
  if(eyeAdjust.y>0.){
   float2 offset=size/float2(aspect,1.)*iris.z*.16;
   float2 dx=float2(offset.x,0.),dy=float2(0.,offset.y);
   float3 blur=(float3(photo.eval(p+dx).rgb)+float3(photo.eval(p-dx).rgb)
               +float3(photo.eval(p+dy).rgb)+float3(photo.eval(p-dy).rgb))*.25;
   result+=clamp(y-luma(blur),-.16,.16)*ring*eyeAdjust.y*1.35;
  }
 }
 float whites=smoothstep(1.,1.18,r)*smoothstep(.16,.52,y)*eyeAdjust.z;
 result=mix(result,float3(y+.45*(1.-y)),whites*.78);
 float2 shine=float2(dot(delta,axis),dot(delta,down))-float2(-.31,-.34);
 float glint=exp(-dot(shine,shine)*44.)*eyeAdjust.w;
 return mix(c,mix(result,float3(1.),glint),mask);
}
`;
