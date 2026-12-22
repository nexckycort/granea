import {hexLab} from './color';
import {hairColors,type HairColor,type Lab} from './model';

/** Copies `source` through a grid of offsets and adds the smooth tone that makes the copy fit. */
export const patchSource=`
uniform shader image;
uniform shader source;
uniform shader offsets;
uniform shader tone;
uniform shader mask;
uniform float4 grid;
uniform float2 cells;
uniform float range;
half4 main(float2 p){
 half4 below=image.eval(p);
 float amount=mask.eval(p).a;
 if(amount<=0.)return below;
 float2 at=(p-grid.xy)/grid.zw-.5;
 float2 base=floor(at);
 float2 f=smoothstep(.15,.85,at-base);
 float3 sum=float3(0.);
 for(int i=0;i<4;i++){
  float2 corner=float2(mod(float(i),2.),floor(float(i)/2.));
  float2 w=mix(1.-f,f,corner);
  float3 code=floor(float3(offsets.eval(clamp(base+corner,float2(0.),cells-1.)+.5).rgb)*255.+.5);
  float2 offset=code.xy*4.+float2(mod(code.z,4.),mod(floor(code.z/4.),4.))-512.
   +float2(mod(floor(code.z/16.),4.),floor(code.z/64.))*.25;
  // Whole pixels only: a fractional offset would soften the copied texture.
  sum+=w.x*w.y*float3(source.eval(p+floor(offset*grid.zw+.5)).rgb);
 }
 sum+=(float3(tone.eval(base+f+.5).rgb)*255./127.-1.)*range;
 return mix(below,half4(half3(clamp(sum,0.,float(below.a))),below.a),half(amount));
}`;

export const toneSource=`
uniform shader image;
uniform shader tone;
uniform shader mask;
uniform float4 grid;
uniform float range;
uniform float amount;
half4 main(float2 p){
 half4 below=image.eval(p);
 float3 shift=(float3(tone.eval((p-grid.xy)/grid.zw).rgb)*255./127.-1.)*range;
 float3 color=float3(below.rgb)+shift*amount*float(mask.eval(p).a);
 return half4(half3(clamp(color,0.,float(below.a))),below.a);
}`;

export const cloneSource=`
uniform shader image;
uniform shader source;
uniform shader mask;
uniform float4 bounds;
uniform float2 offset;
uniform float amount;
half4 main(float2 p){
 half4 below=image.eval(p);
 float2 from=p+offset;
 float inside=step(bounds.x,from.x)*step(bounds.y,from.y)*step(from.x,bounds.z)*step(from.y,bounds.w);
 return mix(below,source.eval(from),half(inside*amount)*mask.eval(p).a);
}`;

const oklab=`
float3 toLab(float3 c){
 c=mix(c/12.92,pow((max(c,0.)+.055)/1.055,float3(2.4)),step(.04045,c));
 float3 q=pow(max(float3(
  dot(c,float3(.4122214708,.5363325363,.0514459929)),
  dot(c,float3(.2119034982,.6806995451,.1073969566)),
  dot(c,float3(.0883024619,.2817188376,.6299787005))),1e-7),float3(1./3.));
 return float3(
  dot(q,float3(.2104542553,.7936177850,-.0040720468)),
  dot(q,float3(1.9779984951,-2.4285922050,.4505937099)),
  dot(q,float3(.0259040371,.7827717662,-.8086757660)));
}
float3 toRgb(float3 lab){
 float3 q=float3(
  lab.x+.3963377774*lab.y+.2158037573*lab.z,
  lab.x-.1055613458*lab.y-.0638541728*lab.z,
  lab.x-.0894841775*lab.y-1.2914855480*lab.z);
 q=q*q*q;
 float3 c=float3(
  dot(q,float3(4.0767416621,-3.3077115913,.2309699292)),
  dot(q,float3(-1.2684380046,2.6097574011,-.3413193965)),
  dot(q,float3(-.0041960863,-.7034186147,1.7076147010)));
 c=clamp(c,0.,1.);
 return mix(c*12.92,1.055*pow(max(c,1e-6),float3(1./2.4))-.055,step(.0031308,c));
}
// Judges color on a small neighbourhood, so noise and single bright strands do not leave speckles.
float3 around(float2 p,float reach){
 float3 sum=float3(image.eval(p).rgb)*2.;
 sum+=float3(image.eval(p+float2(reach,0.)).rgb)+float3(image.eval(p-float2(reach,0.)).rgb);
 sum+=float3(image.eval(p+float2(0.,reach)).rgb)+float3(image.eval(p-float2(0.,reach)).rgb);
 return toLab(sum/6.);
}`;

const inputs=`
uniform shader image;
uniform shader mask;
uniform float3 reference;
uniform float amount;
uniform float reach;`;

export const teethSource=inputs+oklab+`
half4 main(float2 p){
 half4 below=image.eval(p);
 float strength=float(mask.eval(p).a)*amount;
 if(strength<=0.)return below;
 float3 near=around(p,reach);
 // Lips and gums are redder than the teeth under the brush, and the gaps are much darker.
 float tooth=(1.-smoothstep(reference.y+.018,reference.y+.05,near.y))*smoothstep(reference.x-.32,reference.x-.14,near.x);
 float3 lab=toLab(float3(below.rgb));
 float3 white=lab;
 white.x+=lab.x*(1.-lab.x)*.38;
 white.y=mix(lab.y,0.,.55);
 white.z=lab.z>0.?mix(lab.z,.006,.85):lab.z;
 return half4(half3(toRgb(mix(lab,white,strength*tooth))),1.)*below.a;
}`;

export const hairSource=inputs+`
uniform float3 dye;
uniform float curve;
uniform float tolerance;`+oklab+`
half4 main(float2 p){
 half4 below=image.eval(p);
 float strength=float(mask.eval(p).a)*amount;
 if(strength<=0.)return below;
 float3 gap=(around(p,reach)-reference)*float3(.7,2.4,2.4);
 strength*=1.-smoothstep(tolerance,tolerance*1.8,length(gap));
 float3 lab=toLab(float3(below.rgb));
 // A power curve moves the overall lightness and keeps the order of highlights and shadows.
 float light=pow(clamp(lab.x,0.,1.),curve);
 float body=clamp(light/max(dye.x,.05),.25,1.12)*(1.-smoothstep(.82,1.,light));
 float2 tint=dye.yz*body+(lab.yz-reference.yz)*.3;
 return half4(half3(toRgb(mix(lab,float3(light,tint),strength))),1.)*below.a;
}`;

/**
 * An automatic selection already leaves skin and background out, so highlights may differ more from the
 * typical color. Dyes go only so far in lightness: dark hair lifted to platinum would show nothing but noise.
 */
export function hairUniforms(color:HairColor,reference:Lab,reach:number,selected=false){
 const dye=hexLab(hairColors[color]);
 const from=Math.max(.12,Math.min(.92,reference[0]));
 const to=Math.max(from-.3,Math.min(from+.26,dye[0]));
 const curve=Math.max(.45,Math.min(2.4,Math.log(Math.max(.05,Math.min(.95,to)))/Math.log(from)));
 return {dye:[Math.max(.12,from**curve),dye[1],dye[2]],curve,tolerance:(.05+reach*.25)*(selected?1.3:1)};
}
