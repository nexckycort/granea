import type {Face} from './face';
import {colorChannels,makeupActive,type Makeup,type MakeupPart} from './makeup';
import {innerLipPoints,makeupGeometry,outerLipPoints,strokeCount} from './makeupGeometry';

// Signed distance to a polygon held in a uniform array; negative inside.
const polygonDistance=(name:string,array:string,count:number)=>`
float ${name}(float2 p){
 float2 d0=p-${array}[0];
 float d=dot(d0,d0),s=1.;
 float2 previous=${array}[${count-1}];
 for(int i=0;i<${count};i++){
  float2 current=${array}[i];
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
 * extra math and filters grade the makeup together with the skin. Every shape is analytic and reads
 * the photo once per pixel, so it is not a spatial layer and adds no samples to the layer budget.
 */
export const makeupShaderSource=`
uniform shader photo;
uniform float2 size;
uniform float aspect;
uniform float4 box;
uniform float2 lipsOuter[${outerLipPoints}];
uniform float2 lipsInner[${innerLipPoints}];
uniform float4 lipsBox;
uniform float4 cheeks[2];
uniform float2 axis;
uniform float4 strokes[${strokeCount}];
uniform float radii[${strokeCount}];
uniform float feather;
uniform float4 lipColor;
uniform float4 blushColor;
uniform float4 contourColor;
uniform float4 highlightColor;

float luma(float3 c){return dot(c,float3(.2126,.7152,.0722));}
// The makeup colour scaled by the brightness underneath, so skin texture and highlights show through.
float3 tinted(float3 c,float3 color){return clamp(color*(.5+luma(c)),0.,1.);}
${polygonDistance('outerLips','lipsOuter',outerLipPoints)}
${polygonDistance('innerLips','lipsInner',innerLipPoints)}
half4 main(float2 p){
 half4 base=photo.eval(p);
 float2 q=p/size*float2(aspect,1.);
 if(q.x<box.x||q.y<box.y||q.x>box.z||q.y>box.w)return base;
 float3 c=float3(base.rgb);
 if(contourColor.a+highlightColor.a>0.){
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
 if(lipColor.a>0.&&q.x>lipsBox.x&&q.y>lipsBox.y&&q.x<lipsBox.z&&q.y<lipsBox.w){
  // The inner ring is the open mouth, which keeps teeth and tongue free of lipstick.
  float m=smoothstep(feather,-feather,outerLips(q))*smoothstep(-feather*.5,feather*.3,innerLips(q));
  c=mix(c,tinted(c,lipColor.rgb),m*lipColor.a*.85);
 }
 return half4(half3(clamp(c,0.,1.)),base.a);
}
`;

const colorKeys:Record<MakeupPart,string>={lips:'lipColor',blush:'blushColor',contour:'contourColor',highlight:'highlightColor'};

/**
 * Uniforms for one output size, or `undefined` when there is nothing to draw: no makeup, or no face.
 * `aspect` is the width over height of the source photo, which the output stretches to fill.
 */
export function makeupUniforms(makeup:Makeup|undefined,face:Face|null|undefined,width:number,height:number,aspect:number){
 if(!face||!makeupActive(makeup)||!(aspect>0))return;
 const geometry=makeupGeometry(face,aspect);
 const values:Record<string,number[]>={size:[width,height],aspect:[aspect],...geometry,feather:[geometry.feather]};
 for(const [part,key] of Object.entries(colorKeys) as [MakeupPart,string][]){
  const tone=makeup[part];
  values[key]=tone?[...colorChannels(tone.color),tone.amount/100*makeup.strength/100]:[0,0,0,0];
 }
 return values;
}
