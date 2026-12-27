import {withResources} from '../render/resources';
import {runShader,pixelsOf} from './raster';
import type {SkImage} from '@shopify/react-native-skia';

const softenSource=`
uniform shader image;
uniform float sigma;
half4 main(float2 p){
 float3 sum=float3(0.);
 float total=0.;
 for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){
  float2 d=float2(float(x),float(y));
  float w=exp(-dot(d,d)/(2.*sigma*sigma));
  sum+=w*float3(image.eval(p+d).rgb);
  total+=w;
 }
 return half4(half3(sum/total),1.);
}`;

/** Averages neighbours of similar color. Eyes, lips and nose differ by more than uneven skin does. */
const evenSource=`
uniform shader image;
uniform float reach;
half4 main(float2 p){
 float3 here=float3(image.eval(p).rgb);
 float3 sum=here;
 float total=1.;
 for(int i=0;i<44;i++){
  float r=sqrt((float(i)+.5)/44.);
  float a=float(i)*2.399963;
  float3 there=float3(image.eval(p+float2(cos(a),sin(a))*r*reach).rgb);
  float3 d=there-here;
  float w=exp(-r*r*1.4-dot(d,d)*36.);
  sum+=there*w;
  total+=w;
 }
 return half4(half3(sum/total),1.);
}`;

export const smoothRange=48/255;
const differenceSource=`
uniform shader base;
uniform shader light;
half4 main(float2 p){
 float3 d=(float3(base.eval(p).rgb)-float3(light.eval(p).rgb))/${smoothRange.toFixed(6)};
 return half4(half3((clamp(d,-1.,1.)+1.)*127./255.),1.);
}`;

/**
 * Evens out blotches between the size of a pore and the size of the brush. Only the difference between
 * an edge-preserving blur and a light blur is returned, so detail finer than `texture` is never touched.
 */
export function smoothTone(area:SkImage,radius:number,texture:number){
 const width=area.width(),height=area.height(),reach=Math.max(3,Math.min(26,radius*.6));
 return withResources(own=>{
  const run=(source:string,uniforms:number[],inputs:SkImage[])=>own(runShader(source,uniforms,inputs,width,height));
  const light=run(softenSource,[texture],[area]);
  const base=run(evenSource,[reach*.55],[run(evenSource,[reach],[light])]);
  return {tone:pixelsOf(run(softenSource,[.7],[run(differenceSource,[],[base,light])])),range:smoothRange};
 });
}
