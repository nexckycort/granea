import {pointShader,pointLimit,pointUniforms} from '../selective/points';
import {maskBody,maskDeclarations,maskKind,maskUniforms,maskVeil,type MaskKind,type MaskView} from '../masks/mask-shader';
import {line,type Edit, effective, cropSize, bands} from '../editor/model.ts';
function buildShader(detail:boolean,masks:MaskKind='none'){return `
uniform shader photo;
uniform float2 size;
uniform float2 cropOffset;
uniform float4 geom; // crop source fractions, rotation radians, mirror
uniform float4 geometry; // rotated aspect, original aspect, perspective, rotated height scale
uniform float4 light; // exposure, contrast, highlights, shadows
uniform float4 tone; // whites, blacks, temp, tint
uniform float4 color; // vibrance, sat, fade, grain
uniform float4 detail; // vignette, sharp, blur, clarity
uniform float4 curve0;
uniform float4 curve1;
uniform float4 curve2;
uniform float4 curve3;
uniform float4 ends;
uniform float4 curveLuma;
uniform float lumaEnd;
uniform float3 hsl0;
uniform float3 hsl1;
uniform float3 hsl2;
uniform float3 hsl3;
uniform float3 hsl4;
uniform float3 hsl5;
uniform float3 hsl6;
uniform float3 hsl7;
uniform float3 pointPosition[${pointLimit}];
uniform float4 pointAdjust[${pointLimit}];
${maskDeclarations(masks)}

float lum(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float3 sat(float3 c,float s){return mix(float3(lum(c)),c,s);}
float curve(float v,float4 points,float end){
 v=clamp(v,0.,1.)*4.;
 if(v<1.)return mix(points.x,points.y,v);
 if(v<2.)return mix(points.y,points.z,v-1.);
 if(v<3.)return mix(points.z,points.w,v-2.);
 return mix(points.w,end,v-3.);
}
float3 rgbToHsl(float3 c){
 float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),d=hi-lo,l=(hi+lo)*.5;
 float h=0.,s=0.;
 if(d>.00001){
 s=d/max(.00001,1.-abs(2.*l-1.));
 if(hi==c.r)h=(c.g-c.b)/d;
 else if(hi==c.g)h=(c.b-c.r)/d+2.;
 else h=(c.r-c.g)/d+4.;
 h=fract(h/6.);
 }
 return float3(h,s,l);
}
float3 hslToRgb(float3 h){
 float3 p=clamp(abs(fract(h.x+float3(0.,.6666667,.3333333))*6.-3.)-1.,0.,1.);
 return h.z+(p-.5)*(1.-abs(2.*h.z-1.))*h.y;
}
float hash(float2 q){return fract(sin(dot(q,float2(12.9898,78.233)))*43758.5453);}
// Value noise on a lattice tied to the image, not to output pixels, so grain keeps its size from preview to export.
float grainNoise(float2 uv){
 float2 q=uv*float2(size.x/size.y,1.)*720.;
 float2 i=floor(q),f=fract(q);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+float2(1.,0.)),f.x),mix(hash(i+float2(0.,1.)),hash(i+float2(1.,1.)),f.x),f.y)-.5;
}
${detail?`float3 ring(float2 k,float r){
 return (float3(photo.eval(k+float2(r,0.)).rgb)+float3(photo.eval(k-float2(r,0.)).rgb)+float3(photo.eval(k+float2(0.,r)).rgb)+float3(photo.eval(k-float2(0.,r)).rgb))*.25;
}
float3 diagonalRing(float2 k,float r){
 float d=r*.7071;
 return (float3(photo.eval(k+float2(d,d)).rgb)+float3(photo.eval(k-float2(d,d)).rgb)+float3(photo.eval(k+float2(d,-d)).rgb)+float3(photo.eval(k-float2(d,-d)).rgb))*.25;
}
`:''}float weight(float h,float center){
 float d=abs(h-center);d=min(d,1.-d);
 return 1.-smoothstep(.0,.13,d);
}
float2 coords(float2 p){
 float2 q=(p/size-.5)*geom.xy+cropOffset;
 q.x*=1.+geometry.z*q.y;
 q.x*=geom.w;
 q.x*=geometry.x;
 float a=geom.z;
 q=float2(cos(a)*q.x+sin(a)*q.y,-sin(a)*q.x+cos(a)*q.y);
 q*=geometry.w;
 q.x/=geometry.y;
 return (q+.5)*size;
}
half4 main(float2 p){
 float2 uv=p/size;
 float2 k=coords(p);
 float3 c=float3(photo.eval(k).rgb);
${detail?` // Detail radii scale with the output so a 360 dp preview and a full-size export match.
 float unit=min(size.x,size.y)/360.;
 if(detail.z>.001){
  float r=unit*(1.+detail.z*6.);
  float3 blurred=(c+ring(k,r*.5)*4.+diagonalRing(k,r*.75)*4.+ring(k,r)*4.)/13.;
  c=mix(c,blurred,detail.z*.9);
 }
 if(detail.y>.001)c+=(c-ring(k,unit))*detail.y;
 if(abs(detail.w)>.001)c+=(c-diagonalRing(k,unit*6.))*detail.w*.5;
`:''} // Exposure scales encoded values, which saved edits and camera profiles are tuned for. In linear
 // light, +100 is about 4.4 stops. Changing this curve needs a migration of saved exposure values.
 c*=pow(2.,light.x);
 float l=lum(c);
 c=(c-.5)*(1.+light.y)+.5;
 c+=light.z* smoothstep(.35,1.,l)*.35+light.w*(1.-smoothstep(.0,.7,l))*.35;
 c+=tone.x*l*.25+tone.y*(1.-clamp(l,0.,1.))*.25;
 c*=float3(1.+tone.z*.24,1.+tone.w*.13,1.-tone.z*.27);
 c.g-=tone.w*.12;
 float ch=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
 c=sat(c,max(0.,1.+color.y+color.x*(1.-clamp(ch,0.,1.))));
 c=mix(c,float3(.12)+c*.82,max(0.,color.z));
 float3 h=rgbToHsl(clamp(c,0.,1.));
 // Neutral pixels have no meaningful hue, so colour bands fade out as saturation approaches zero.
 float3 a=smoothstep(.02,.15,h.y)*(hsl0*weight(h.x,0.)+hsl1*weight(h.x,.0833)+hsl2*weight(h.x,.1667)+hsl3*weight(h.x,.3333)+hsl4*weight(h.x,.5)+hsl5*weight(h.x,.6667)+hsl6*weight(h.x,.75)+hsl7*weight(h.x,.875));
 h=float3(fract(h.x+a.x*.3),clamp(h.y*(1.+a.y),0.,1.),clamp(h.z+a.z*.22,0.,1.));
 c=hslToRgb(h);
 c=float3(curve(c.r,curve0,ends.x),curve(c.g,curve0,ends.x),curve(c.b,curve0,ends.x));
 c=float3(curve(c.r,curve1,ends.y),curve(c.g,curve2,ends.z),curve(c.b,curve3,ends.w));
 float luminance=lum(c);
 c+=curve(luminance,curveLuma,lumaEnd)-luminance;
${maskBody(masks)}
 ${pointShader}
 float edge=smoothstep(.2,.75,length(uv-.5));
 c*=1.-detail.x*edge*.75;
 c+=grainNoise(uv)*color.w*.24;
${maskVeil(masks)} return half4(clamp(c,0.,1.),1.);
}
`;}
export const shaderSource=buildShader(true);
// Drivers can inline the entire child shader at every sample, even behind a uniform branch.
export const singleSampleSource=buildShader(false);
/** The masks compile into the shader only for edits that have them, so other photos keep the smaller programs. */
export const editVariant=(values:Record<string,number[]>)=>({neighbors:needsNeighbors(values),masks:maskKind(values)});
export const editShaderSource=({neighbors,masks}:ReturnType<typeof editVariant>)=>
 masks==='none'?neighbors?shaderSource:singleSampleSource:buildShader(neighbors,masks);
export function needsNeighbors({detail}:Record<string,number[]>){
 return detail[1]!==0||detail[2]!==0||detail[3]!==0;
}
export function uniforms(edit:Edit,w:number,h:number,sourceW:number,sourceH:number,view?:MaskView){
 const e=effective(edit), r=cropSize(sourceW,sourceH,e),masks=maskUniforms(e.masks,sourceW,sourceH,view);
 if(e.composition?.kind==='half-frame'){sourceW=r.sourceW;sourceH=r.sourceH;if(Math.abs(Math.round(e.rotation/90))%2===1)[sourceW,sourceH]=[sourceH,sourceW];}
 const a=(e.rotation+e.straighten)*Math.PI/180;
 const viewRatio=w/h, cropRatio=r.w/r.h;
 const fillX=Math.min(1,viewRatio/cropRatio),fillY=Math.min(1,cropRatio/viewRatio);
 const scale=1/(1+Math.abs(e.straighten)/28+Math.abs(e.perspective)/180);
 const n=(x:number)=>x/100;
 const cur=(c:number[])=>c.slice(0,4);
 const f=e.cropFrame;
 const cropOffset=f?[(f.x+f.w/2-.5)*scale,(f.y+f.h/2-.5)*scale]:[0,0];
 const u:Record<string,number[]>={cropOffset,...pointUniforms(e.points),...masks,size:[w,h],geom:[r.w/r.sourceW*scale*fillX,r.h/r.sourceH*scale*fillY,a,e.flip?-1:1],geometry:[r.sourceW/r.sourceH,sourceW/sourceH,n(e.perspective),r.sourceH/sourceH],
  light:[n(e.exposure)*2,n(e.contrast),n(e.highlights),n(e.shadows)],tone:[n(e.whites),n(e.blacks),n(e.temperature),n(e.tint)],color:[n(e.vibrance),n(e.saturation),n(e.fade),n(e.grain)],detail:[n(e.vignette),n(e.sharpness),n(e.blur),n(e.clarity)],
  curveLuma:cur(e.luminanceCurve??line),lumaEnd:[(e.luminanceCurve??line)[4]],curve0:cur(e.curves.RGB),curve1:cur(e.curves.R),curve2:cur(e.curves.G),curve3:cur(e.curves.B),ends:[e.curves.RGB[4],e.curves.R[4],e.curves.G[4],e.curves.B[4]]};
 bands.forEach((b,i)=>u['hsl'+i]=e.hsl[b].map(n));
 return u;
}
