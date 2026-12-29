import type {EffectLayer} from '../layers/layers';
import {joinSamples} from '../lens/lens-shader';
import {denoiseSamples} from './cleanup-shader';
import {halationSamples,halationSource} from '../film/halation';

export const spatialEffects=[
 {id:'gaussian-blur',name:'Desenfoque gaussiano',min:0,max:100,initial:25},
 {id:'directional-blur',name:'Desenfoque direccional',min:0,max:100,initial:25},
 {id:'bloom',name:'Bloom',min:0,max:100,initial:25},
 {id:'halation',name:'Halación',min:0,max:100,initial:30},
 {id:'detail-sharpen',name:'Nitidez',min:0,max:100,initial:25},
 {id:'mirror',name:'Espejo horizontal',min:0,max:100,initial:100},
 {id:'pixelate',name:'Pixelar',min:0,max:100,initial:25},
 {id:'aberration',name:'Aberración cromática',min:-100,max:100,initial:25},
 {id:'fisheye',name:'Ojo de pez',min:0,max:100,initial:35},
 {id:'radial-distortion',name:'Distorsión radial',min:-100,max:100,initial:25},
 {id:'prism',name:'Prisma',min:0,max:100,initial:25},
 {id:'star-filter',name:'Destellos de estrella',min:0,max:100,initial:25},
 // Its shader reads a map of the highlights. See `film/halation.ts`. `halation` stays as it was for saved photos.
 {id:'film-halation',name:'Halación de película',min:0,max:100,initial:50},
 {id:'round-lens',name:'Ojo de pez circular',min:0,max:100,initial:100},
] as const;

export type SpatialId=typeof spatialEffects[number]['id'];
/** Reads of the previous stage per output pixel. Each spatial layer reads a finished image, so costs add up. */
type SampledStep=SpatialId|'eye-sharpen'|'denoise'|'lens';
const sampleCounts:Record<SampledStep,number>={
 'eye-sharpen':5,denoise:denoiseSamples,lens:joinSamples,'gaussian-blur':9,'directional-blur':5,bloom:5,halation:5,'detail-sharpen':5,mirror:2,pixelate:2,
 aberration:3,fisheye:2,'round-lens':2,'radial-distortion':2,prism:3,'star-filter':7,'film-halation':halationSamples,
};
export const spatialSampleBudget=55;
export const spatialSamples=(type:SampledStep)=>sampleCounts[type];

export function spatialUniforms(layer:EffectLayer,width:number,height:number){
 return {size:[width,height],parameters:[
  spatialEffects.findIndex(effect=>effect.id===layer.type)+1,
  layer.amount/100,layer.intensity/100,layer.angle??0,
 ],detailParameters:[layer.radius??30,layer.threshold??65]};
}

const header=`
uniform shader sourceImage;
uniform float2 size;
uniform float4 parameters;
uniform float2 detailParameters;

float luminance(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float3 bright(half4 pixel,float threshold){
 float3 c=pixel.rgb;
 return c*smoothstep(threshold,min(1.01,threshold+.13),luminance(c));
}
`;

const glow=(spread:number)=>`
 float threshold=detailParameters.y/100.;
 float2 delta=d*${spread}.;
 float3 glow=(bright(sourceImage.eval(p+float2(delta.x,0.)),threshold)+bright(sourceImage.eval(p-float2(delta.x,0.)),threshold)+
              bright(sourceImage.eval(p+float2(0.,delta.y)),threshold)+bright(sourceImage.eval(p-float2(0.,delta.y)),threshold))*.25;`;
const addGlow='result=half4(base.rgb+glow*amount,base.a);';
const shift=(offset:string)=>`float2 offset=${offset};
 result=half4(sourceImage.eval(p+offset).r,base.g,sourceImage.eval(p-offset).b,base.a);`;
const warp=(factor:string)=>`float2 center=(p-size*.5)/min(size.x,size.y);
 float r2=dot(center,center);
 result=sourceImage.eval(center*(${factor})*min(size.x,size.y)+size*.5);`;

const bodies:Record<Exclude<SpatialId,'film-halation'>,string>={
 'gaussian-blur':`result=base*.25;
 result+=(sourceImage.eval(p+float2(d.x,0.))+sourceImage.eval(p-float2(d.x,0.))+
          sourceImage.eval(p+float2(0.,d.y))+sourceImage.eval(p-float2(0.,d.y)))*.125;
 result+=(sourceImage.eval(p+d)+sourceImage.eval(p-d)+
          sourceImage.eval(p+float2(d.x,-d.y))+sourceImage.eval(p+float2(-d.x,d.y)))*.0625;`,
 'directional-blur':`float2 delta=d*direction;
 result=(sourceImage.eval(p-2.*delta)+sourceImage.eval(p-delta)*2.+base*3.+
         sourceImage.eval(p+delta)*2.+sourceImage.eval(p+2.*delta))/9.;`,
 bloom:glow(2)+addGlow,
 halation:glow(2)+'glow=max(glow-bright(base,threshold)*.65,0.)*float3(1.,.26,.08);'+addGlow,
 'star-filter':glow(4)+'glow+=.5*(bright(sourceImage.eval(p+delta),threshold)+bright(sourceImage.eval(p-delta),threshold));'+addGlow,
 'detail-sharpen':`float2 stepSize=float2(max(1.,scale));
 float3 soft=(sourceImage.eval(p+float2(stepSize.x,0.)).rgb+sourceImage.eval(p-float2(stepSize.x,0.)).rgb+
              sourceImage.eval(p+float2(0.,stepSize.y)).rgb+sourceImage.eval(p-float2(0.,stepSize.y)).rgb)*.25;
 result=half4(base.rgb+(base.rgb-soft)*amount*2.,base.a);`,
 mirror:'result=mix(base,sourceImage.eval(float2(size.x-p.x,p.y)),amount);',
 pixelate:`float block=max(1.,amount*48.*scale);
 result=sourceImage.eval((floor(p/block)+.5)*block);`,
 aberration:shift('(p-size*.5)*amount*.04'),
 prism:shift('direction*amount*24.*scale'),
 'round-lens':`
 float2 delta=p-size*.5;
 float r=length(delta)*2./scale/600.;
 float radius=mix(2.2,1.035,sqrt(amount));
 float edge=r/radius;
 float bend=detailParameters.x*.008;
 float2 pos=size*.5+delta*(1.-bend*(1.-min(1.,edge*edge)))/radius;
 float3 glass=sourceImage.eval(mix(p,pos,amount)).rgb;
 float rim=exp(-abs(edge-.986)*105.);
 glass=glass*(1.-.30*amount*smoothstep(.76,1.,edge))+rim*float3(.22,.14,.1);
 result=half4(mix(glass,float3(.045),smoothstep(.98,1.015,edge)),base.a);`,
 fisheye:warp('1./(1.+amount*r2*2.8)'),
 'radial-distortion':warp('1.+amount*r2*.8'),
};

/** One effect per program: a driver compiles every branch, so unused effects would add their samples. */
export const spatialShaderSource=(type:SpatialId,live=false)=>type==='film-halation'?halationSource:`${header}${live?"\nuniform float shortSide;":""}
half4 main(float2 p){
 float amount=parameters.y;
 float strength=parameters.z;
 float a=parameters.w*.0174532925;
 float2 direction=float2(cos(a),sin(a));
 float scale=${live?"shortSide":"min(size.x,size.y)"}/600.;
 float2 d=float2(max(.01,abs(amount)*detailParameters.x*.24*scale));
 half4 base=sourceImage.eval(p);
 if(amount==0.||strength==0.)return base;
 half4 result=base;
 ${bodies[type]}
 return clamp(mix(base,result,strength),half4(0.),half4(1.));
}
`;
