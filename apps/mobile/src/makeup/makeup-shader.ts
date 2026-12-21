import {eyesActive,type EyeEdit} from './eye-tools';
import {eyeShaderSource,eyeUniforms} from './eye-shader';
import type {Face} from './face';
import {colorChannels,makeupActive,type Makeup,type MakeupPart} from './makeup';
import {browPoints,eyePoints,innerLipPoints,makeupGeometry,outerLipPoints,strokeCount} from './makeup-geometry';

// Signed distance to a polygon held in a uniform array; negative inside.
const polygonDistance=(name:string,array:string,count:number,offset=0)=>`
float ${name}(float2 p){
 float2 d0=p-${array}[${offset}];
 float d=dot(d0,d0),s=1.;
 float2 previous=${array}[${offset+count-1}];
 for(int i=0;i<${count};i++){
  float2 current=${array}[${offset}+i];
  float2 e=previous-current,w=p-current;
  float2 b=w-e*clamp(dot(w,e)/max(dot(e,e),1e-9),0.,1.);
  d=min(d,dot(b,b));
  bool above=p.y>=current.y,below=p.y<previous.y,left=e.x*w.y>e.y*w.x;
  if((above&&below&&left)||(!above&&!below&&!left))s=-s;
  previous=current;
 }
 return s*sqrt(d);
}`;

/**
 * Makeup is drawn on the source photo, before geometry and colour, so crops and rotations need no
 * extra math and filters grade the makeup together with the skin. Only iris sharpening samples neighbouring pixels.
 */
function buildMakeupShader(eyes:boolean){return `
uniform shader photo;
uniform float2 size;
uniform float aspect;
uniform float4 box;
uniform float2 lipsOuter[${outerLipPoints}];
uniform float2 lipsInner[${innerLipPoints}];
uniform float4 lipsBox;
uniform float4 cheeks[2];
uniform float2 axis;
uniform float2 down;
uniform float2 eyeRings[${eyePoints*2}];
uniform float2 browRings[${browPoints*2}];
uniform float4 eyeBoxes[2];
uniform float4 browBoxes[2];
uniform float4 lids[2];
uniform float4 eyeFrames[2];
uniform float4 wings[2];
uniform float4 strokes[${strokeCount}];
uniform float radii[${strokeCount}];
uniform float feather;
uniform float4 lipColor;
uniform float4 blushColor;
uniform float4 contourColor;
uniform float4 highlightColor;
uniform float4 browColor;
uniform float4 shadowColor;
uniform float4 linerColor;

float luma(float3 c){return dot(c,float3(.2126,.7152,.0722));}
// The makeup colour scaled by the brightness underneath, so skin texture and highlights show through.
float3 tinted(float3 c,float3 color){return clamp(color*(.5+luma(c)),0.,1.);}
${polygonDistance('outerLips','lipsOuter',outerLipPoints)}
${polygonDistance('innerLips','lipsInner',innerLipPoints)}
${polygonDistance('eye0','eyeRings',eyePoints)}
${polygonDistance('eye1','eyeRings',eyePoints,eyePoints)}
${polygonDistance('brow0','browRings',browPoints)}
${polygonDistance('brow1','browRings',browPoints,browPoints)}
bool within(float2 q,float4 bounds){return q.x>bounds.x&&q.y>bounds.y&&q.x<bounds.z&&q.y<bounds.w;}
// Eyeshadow fills the lid above the eye; the liner follows the upper lash line and ends in a short wing.
float3 eyeMakeup(float3 c,float2 q,float sd,float4 lid,float4 frame,float4 wing){
 float2 d=q-lid.xy;
 float2 r=float2(dot(d,axis),dot(d,down))/lid.zw;
 float above=-dot(q-frame.xy,down)/frame.z;
 float outside=smoothstep(0.,feather*.6,sd);
 float shadow=exp(-2.6*dot(r,r))*outside*smoothstep(-.3,.5,above);
 c=mix(c,tinted(c,shadowColor.rgb),shadow*shadowColor.a*.7);
 float2 e=wing.zw-wing.xy,w=q-wing.xy;
 float along=clamp(dot(w,e)/max(dot(e,e),1e-9),0.,1.);
 float tip=length(w-e*along);
 float width=frame.w;
 float line=(1.-smoothstep(width*.5,width,sd))*smoothstep(-.5,.1,above);
 line=max(line,1.-smoothstep(width*.3*(1.-along*.8),width*.7*(1.-along*.8),tip));
 return mix(c,linerColor.rgb,line*outside*linerColor.a*.85);
}
${eyes?eyeShaderSource:''}
half4 main(float2 p){
 half4 base=photo.eval(p);
 float2 q=p/size*float2(aspect,1.);
 float3 c=float3(base.rgb);
 // One exit for every pixel. Returning the photo early outside the box left a one-pixel line along
 // the box on GPUs, which sampled the photo at a coarse mip level where the two paths met.
 if(within(q,box)){
${eyes?`  if(lens.a+dot(eyeAdjust,float4(1.))>0.){
   if(within(q,eyeBoxes[0]))c=retouchEye(c,p,q,eye0(q),irises[0]);
   if(within(q,eyeBoxes[1]))c=retouchEye(c,p,q,eye1(q),irises[1]);
  }
`:''}  if(contourColor.a+highlightColor.a>0.){
   float shade=0.,glow=0.;
   for(int i=0;i<${strokeCount};i++){
    float4 s=strokes[i];
    float2 e=s.zw-s.xy,w=q-s.xy;
    float2 d=w-e*clamp(dot(w,e)/max(dot(e,e),1e-9),0.,1.);
    float m=exp(-1.6*dot(d,d)/(radii[i]*radii[i]));
    if(i<${strokeCount/2})shade=max(shade,m);else glow=max(glow,m);
   }
   c=mix(c,c*contourColor.rgb,shade*contourColor.a*.5);
   c=1.-(1.-c)*(1.-highlightColor.rgb*glow*highlightColor.a*.3);
  }
  if(blushColor.a>0.){
   float blush=0.;
   for(int i=0;i<2;i++){
    float2 d=q-cheeks[i].xy;
    float2 r=float2(dot(d,axis),dot(d,float2(-axis.y,axis.x)))/cheeks[i].zw;
    blush=max(blush,exp(-2.2*dot(r,r)));
   }
   c=mix(c,tinted(c,blushColor.rgb),blush*blushColor.a*.55);
  }
  if(shadowColor.a+linerColor.a>0.){
   if(within(q,eyeBoxes[0]))c=eyeMakeup(c,q,eye0(q),lids[0],eyeFrames[0],wings[0]);
   if(within(q,eyeBoxes[1]))c=eyeMakeup(c,q,eye1(q),lids[1],eyeFrames[1],wings[1]);
  }
  if(browColor.a>0.){
   float brow=1.;
   if(within(q,browBoxes[0]))brow=brow0(q);
   if(within(q,browBoxes[1]))brow=min(brow,brow1(q));
   c=mix(c,tinted(c,browColor.rgb),smoothstep(feather*.7,-feather*.5,brow)*browColor.a*.7);
  }
  if(lipColor.a>0.&&within(q,lipsBox)){
   // The inner ring is the open mouth, which keeps teeth and tongue free of lipstick.
   float m=smoothstep(feather,-feather,outerLips(q))*smoothstep(-feather*.5,feather*.3,innerLips(q));
   c=mix(c,tinted(c,lipColor.rgb),m*lipColor.a*.85);
  }
  c=clamp(c,0.,1.);
 }
 return half4(half3(c),base.a);
}
`;}
export const makeupShaderSource=buildMakeupShader(true);
export const cosmeticsSource=buildMakeupShader(false);

const colorKeys:Record<MakeupPart,string>={lips:'lipColor',blush:'blushColor',contour:'contourColor',highlight:'highlightColor',brows:'browColor',shadow:'shadowColor',liner:'linerColor'};

/**
 * Uniforms for one output size, or `undefined` when there is nothing to draw: no makeup, or no face.
 * `aspect` is the width over height of the source photo, which the output stretches to fill.
 */
export function makeupUniforms(makeup:Makeup|undefined,face:Face|null|undefined,width:number,height:number,aspect:number,eyes?:EyeEdit){
 if(!face||(!makeupActive(makeup)&&!eyesActive(eyes))||!(aspect>0))return;
 const geometry=makeupGeometry(face,aspect);
 const values:Record<string,number[]>={size:[width,height],aspect:[aspect],...geometry,...eyeUniforms(face,aspect,geometry,eyes),feather:[geometry.feather]};
 for(const [part,key] of Object.entries(colorKeys) as [MakeupPart,string][]){
  const tone=makeup?.[part];
  values[key]=tone&&makeup?[...colorChannels(tone.color),tone.amount/100*makeup.strength/100]:[0,0,0,0];
 }
 return values;
}
