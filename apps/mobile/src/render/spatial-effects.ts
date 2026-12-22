import type {EffectLayer} from '../layers/layers';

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
] as const;

/** Upstream evaluations per output pixel. Spatial passes nest, so their costs multiply. */
type SampledEffect=typeof spatialEffects[number]['id']|'eye-sharpen';
const sampleCounts:Record<SampledEffect,number>={
 'eye-sharpen':5,'gaussian-blur':9,'directional-blur':5,bloom:5,halation:6,'detail-sharpen':5,mirror:2,pixelate:2,
 aberration:3,fisheye:2,'radial-distortion':2,prism:3,'star-filter':7,
};
export const spatialSampleBudget=100;
export const spatialSamples=(type:SampledEffect)=>sampleCounts[type];

export function spatialUniforms(layer:EffectLayer,width:number,height:number){
 return {size:[width,height],parameters:[
  spatialEffects.findIndex(effect=>effect.id===layer.type)+1,
  layer.amount/100,layer.intensity/100,layer.angle??0,
 ],detailParameters:[layer.radius??30,layer.threshold??65]};
}

export const spatialShaderSource=`
uniform shader sourceImage;
uniform float2 size;
uniform float4 parameters;
uniform float2 detailParameters;

float luminance(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float3 bright(float2 p,float threshold){
 float3 c=sourceImage.eval(p).rgb;
 return c*smoothstep(threshold,min(1.01,threshold+.13),luminance(c));
}
half4 main(float2 p){
 float kind=parameters.x;
 float amount=parameters.y;
 float strength=parameters.z;
 float a=parameters.w*.0174532925;
 float2 direction=float2(cos(a),sin(a));
 float scale=min(size.x,size.y)/600.;
 float2 d=float2(max(.01,abs(amount)*detailParameters.x*.24*scale));
 half4 base=sourceImage.eval(p);
 if(amount==0.||strength==0.)return base;
 half4 result=base;
 if(kind==1.){
  result=base*.25;
  result+=(sourceImage.eval(p+float2(d.x,0.))+sourceImage.eval(p-float2(d.x,0.))+
           sourceImage.eval(p+float2(0.,d.y))+sourceImage.eval(p-float2(0.,d.y)))*.125;
  result+=(sourceImage.eval(p+d)+sourceImage.eval(p-d)+
           sourceImage.eval(p+float2(d.x,-d.y))+sourceImage.eval(p+float2(-d.x,d.y)))*.0625;
 } else if(kind==2.){
  float2 delta=d*direction;
  result=(sourceImage.eval(p-2.*delta)+sourceImage.eval(p-delta)*2.+base*3.+
          sourceImage.eval(p+delta)*2.+sourceImage.eval(p+2.*delta))/9.;
 } else if(kind==3.||kind==4.||kind==12.){
  float threshold=detailParameters.y/100.;
  float2 delta=kind==12.?d*4.:d*2.;
  float3 glow=(bright(p+float2(delta.x,0.),threshold)+bright(p-float2(delta.x,0.),threshold)+
               bright(p+float2(0.,delta.y),threshold)+bright(p-float2(0.,delta.y),threshold))*.25;
  if(kind==4.)glow=max(glow-bright(p,threshold)*.65,0.)*float3(1.,.26,.08);
  if(kind==12.){
   glow+=.5*(bright(p+float2(delta.x,delta.y),threshold)+bright(p-float2(delta.x,delta.y),threshold));
  }
  result=half4(base.rgb+glow*amount,base.a);
 } else if(kind==5.){
  float2 stepSize=float2(max(1.,scale));
  float3 soft=(sourceImage.eval(p+float2(stepSize.x,0.)).rgb+sourceImage.eval(p-float2(stepSize.x,0.)).rgb+
              sourceImage.eval(p+float2(0.,stepSize.y)).rgb+sourceImage.eval(p-float2(0.,stepSize.y)).rgb)*.25;
  result=half4(base.rgb+(base.rgb-soft)*amount*2.,base.a);
 } else if(kind==6.)result=mix(base,sourceImage.eval(float2(size.x-p.x,p.y)),amount);
 else if(kind==7.){
  float block=max(1.,amount*48.*scale);
  result=sourceImage.eval((floor(p/block)+.5)*block);
 } else if(kind==8.||kind==11.){
  float2 offset=kind==8.?(p-size*.5)*amount*.04:direction*amount*24.*scale;
  result=half4(sourceImage.eval(p+offset).r,base.g,sourceImage.eval(p-offset).b,base.a);
 } else if(kind==9.||kind==10.){
  float2 center=(p-size*.5)/min(size.x,size.y);
  float r2=dot(center,center);
  float warp=kind==9.?1./(1.+amount*r2*2.8):1.+amount*r2*.8;
  result=sourceImage.eval(center*warp*min(size.x,size.y)+size*.5);
 }
 return clamp(mix(base,result,strength),half4(0.),half4(1.));
}
`;
