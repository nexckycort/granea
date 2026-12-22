import {bounded,isObject,finite} from '../lib/validate';

export const pointLimit=6;
export type Point={
 x:number;y:number;radius:number;
 exposure:number;contrast:number;saturation:number;temperature:number;
};

export function newPoint(x:number,y:number):Point{
 return {x,y,radius:.25,exposure:0,contrast:0,saturation:0,temperature:0};
}

export function readPoints(input:unknown){
 if(!Array.isArray(input))return;
 const points:Point[]=[];
 for(const item of input.slice(0,pointLimit) as unknown[]){
  if(!isObject(item)||!finite(item.x)||!finite(item.y))continue;
  points.push({
   x:bounded(item.x,0,1,.5),y:bounded(item.y,0,1,.5),radius:bounded(item.radius,.03,1,.25),
   exposure:bounded(item.exposure,-100,100,0),contrast:bounded(item.contrast,-100,100,0),
   saturation:bounded(item.saturation,-100,100,0),temperature:bounded(item.temperature,-100,100,0),
  });
 }
 return points.length?points:undefined;
}

export function pointUniforms(points:Point[]=[]){
 const position:number[]=[],adjust:number[]=[];
 for(let i=0;i<pointLimit;i++){
  const p=points[i];
  if(p){
   position.push(p.x,p.y,p.radius);
   adjust.push(p.exposure/50,p.contrast/100,p.saturation/100,p.temperature/100);
  }else{
   position.push(0,0,0);
   adjust.push(0,0,0,0);
  }
 }
 return {pointPosition:position,pointAdjust:adjust};
}

// Local changes use the same input color, so overlapping points commute.
export const pointShader=`
 if(pointPosition[0].z>0.){
  float4 changes=float4(0.);
  float2 scale=size/min(size.x,size.y);
  for(int i=0;i<${pointLimit};i++){
   float3 pt=pointPosition[i];
   float d=length((uv-pt.xy)*scale);
   changes+=pointAdjust[i]*(1.-smoothstep(.12,1.,d/max(.001,pt.z)));
  }
  changes=clamp(changes,float4(-2.,-1.,-1.,-1.),float4(2.,1.,1.,1.));
  c*=exp2(changes.x);
  c=(c-.5)*(1.+changes.y)+.5;
  c=sat(c,1.+changes.z);
  c+=float3(.12,.02,-.12)*changes.w;
 }`;
