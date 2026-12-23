import {fitEdge} from '../cutout/cutout-model';
import {isShape,maskLimit,rasterAreas,shapeKinds,type LocalMask} from './mask-model';

/** Long edge of the areas, on disk and as a texture. Distances interpolate, so edges stay smooth in large exports. */
export const areaEdge=512;
/** Distances are measured in this fraction of the long edge, whatever the size of the raster. */
export const distanceEdge=256;
export const areaSize=(width:number,height:number)=>fitEdge(width,height,areaEdge);

/** What a render can show: a preview may lack the areas while they load, and only a preview has an overlay. */
export type MaskView={areas?:boolean;overlay?:string};

/** Uniforms of the enabled masks. Without any, the edit uses a shader that knows nothing about masks. */
export function maskUniforms(masks:readonly LocalMask[]|undefined,sourceW:number,sourceH:number,{areas=true,overlay}:MaskView={}):Record<string,number[]>{
 const shown=masks?.filter(mask=>mask.enabled&&(areas||isShape(mask.area)))??[];
 if(!shown.length)return {};
 const maskShape:number[]=[],maskTone:number[]=[],maskLight:number[]=[];
 let slot=0;
 for(let i=0;i<maskLimit;i++){
  const mask=shown[i];
  if(!mask){
   maskShape.push(0,0,0,0);maskTone.push(0,0,0,0);maskLight.push(0,0,0,0);
   continue;
  }
  const {area}=mask;
  if(isShape(area))maskShape.push(shapeKinds.indexOf(area.kind)+1,area.x,area.y,area.radius);
  else maskShape.push(4,area.soft,area.shift,slot++);
  maskTone.push(mask.exposure/100*2,mask.contrast/100,mask.saturation/100,mask.invert?1:0);
  maskLight.push(mask.highlights/100,mask.shadows/100,mask.temperature/100,mask.id===overlay?1:0);
 }
 const {width,height}=areaSize(sourceW,sourceH);
 return {maskShape,maskTone,maskLight,...(slot?{maskGrid:[width,height,slot>3?2:1]}:{})};
}

export type MaskKind='none'|'shapes'|'areas';
export const maskKind=(values:Record<string,number[]>):MaskKind=>!('maskShape' in values)?'none':'maskGrid' in values?'areas':'shapes';
export const maskTiles=(masks:readonly LocalMask[]|undefined)=>rasterAreas(masks).length>3?2:1;

export const maskDeclarations=(kind:MaskKind)=>kind==='none'?'':`
uniform float4 maskShape[${maskLimit}]; // kind, then center and radius, or softness, shift and slot
uniform float4 maskTone[${maskLimit}]; // exposure, contrast, saturation, invert
uniform float4 maskLight[${maskLimit}]; // highlights, shadows, temperature, overlay
${kind==='areas'?`uniform shader maskAreas; // signed distances, one area per channel and up to two tiles
uniform float3 maskGrid; // tile size and count
float maskDistance(float3 a,float3 b,float slot){
 float v=slot<.5?a.x:slot<1.5?a.y:slot<2.5?a.z:slot<3.5?b.x:slot<4.5?b.y:b.z;
 return (v*255.-128.)/16.;
}`:''}`;

/** `c` is the color, `uv` the place in the output and `k` the place in the photo. Reads the photo no more times. */
export const maskBody=(kind:MaskKind)=>kind==='none'?'':`
 float veil=0.;
${kind==='areas'?` float2 areaPoint=clamp(k/size*maskGrid.xy,float2(.5),maskGrid.xy-.5);
 float3 areasA=float3(maskAreas.eval(areaPoint).rgb);
 float3 areasB=float3(maskAreas.eval(areaPoint+float2(0.,maskGrid.z>1.5?maskGrid.y:0.)).rgb);
`:''} for(int i=0;i<${maskLimit};i++){
  float4 shape=maskShape[i];
  if(shape.x>.5){
   float4 tones=maskTone[i];
   float4 lights=maskLight[i];
   float d=length((uv-shape.yz)*float2(size.x/size.y,1.));
   // Radial masks feather from 45% of the radius; the circular brush keeps a short, hard edge.
   float m=1.-smoothstep(shape.w*(shape.x>2.5?.92:.45),shape.w,d);
   if(shape.x>1.5 && shape.x<2.5)m=1.-smoothstep(shape.z-shape.w,shape.z+shape.w,uv.y);
${kind==='areas'?`   if(shape.x>3.5){
    // Small outputs need a ramp of about one pixel to stay free of steps.
    float ramp=max(shape.y,.6*${distanceEdge}./max(size.x,size.y));
    m=smoothstep(-ramp,ramp,maskDistance(areasA,areasB,shape.w)+shape.z);
   }
`:''}   if(tones.w>.5)m=1.-m;
   float3 mc=c*pow(2.,tones.x);
   float ml=lum(mc);
   mc=(mc-.5)*(1.+tones.y)+.5;
   mc+=lights.x*smoothstep(.35,1.,ml)*.35+lights.y*(1.-smoothstep(.0,.7,ml))*.35;
   mc*=float3(1.+lights.z*.24,1.,1.-lights.z*.27);
   mc=sat(mc,1.+tones.z);
   c=mix(c,mc,m);
   veil=max(veil,m*lights.w);
  }
 }`;
export const maskVeil=(kind:MaskKind)=>kind==='none'?'':` c=mix(clamp(c,0.,1.),float3(.85,.3,.24),veil*.55);
`;
