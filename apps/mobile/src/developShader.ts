import {developFeatures,toneNodes,type Develop,type DevelopFeatures,type Triple} from './develop';

export type PreFeatures=Pick<DevelopFeatures,'calibration'|'sharpen'|'detail'>;
export type PostFeatures=Pick<DevelopFeatures,'tone'|'hsl'|'mixer'|'grade'|'vignette'|'grain'>;

/** Blurred copies of the photo used by texture, clarity, dehaze and noise reduction. Radii are relative to the long edge. */
export const detailTextures={soft:{maxEdge:800,sigma:.0025},wide:{maxEdge:160,sigma:.025}} as const;

const shared=`
float lum(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float hash(float2 cell){return fract(sin(dot(cell,float2(12.9898,78.233)))*43758.5453);}
`;

export function hasPre(features:PreFeatures){return features.calibration||features.sharpen||features.detail;}
export function hasPost(features:PostFeatures){return features.tone||features.hsl||features.mixer||features.grade||features.vignette||features.grain;}

const preKeys=['calibration','sharpen','detail'] as const;
const postKeys=['tone','hsl','mixer','grade','vignette','grain'] as const;
export function preKey(features:PreFeatures){return preKeys.filter(key=>features[key]).join(',');}
export function postKey(features:PostFeatures){return postKeys.filter(key=>features[key]).join(',');}

export function developPreSource(features:PreFeatures){
 return `
uniform shader photo;
${features.detail?'uniform shader soft;\nuniform shader wide;\nuniform float4 detailA;\nuniform float2 noise;\nuniform float3 airlight;':''}
${features.sharpen?'uniform float4 sharpen;':''}
${features.calibration?'uniform float3 calR;\nuniform float3 calG;\nuniform float3 calB;\nuniform float shadowTint;':''}
uniform float developAmount;
${shared}
half4 main(float2 p){
 float4 source=photo.eval(p);
 float3 c=source.rgb;
 float3 original=c;
 ${features.detail?`
 float3 s=soft.eval(p).rgb;
 float3 w=wide.eval(p).rgb;
 float keep=1.-smoothstep(.03,.16,length(c-s));
 c+=(lum(s)-lum(c))*noise.x*keep;
 c=lum(c)+mix(c-lum(c),s-lum(s),noise.y*keep);
 // Edges against the blurs are compressed so strong contrast boundaries do not grow halos.
 float3 fine=c-s;
 c+=fine/(1.+abs(fine)*8.)*detailA.x*.9;
 float y=lum(c);
 float mid=1.-(2.*y-1.)*(2.*y-1.);
 float local=y-lum(w);
 c+=local/(1.+abs(local)*8.)*detailA.y*mid;
 float dark=min(w.r,min(w.g,w.b));
 float t=max(1.-max(detailA.z,0.)*.85*dark,.25);
 c=(c-airlight)/t+airlight;
 c=mix(c,airlight,max(-detailA.z,0.)*.4);`:''}
 ${features.sharpen?`
 float r=sharpen.y;
 float3 a=photo.eval(p+float2(r,0.)).rgb,b=photo.eval(p-float2(r,0.)).rgb,d=photo.eval(p+float2(0.,r)).rgb,e=photo.eval(p-float2(0.,r)).rgb;
 float3 avg=(a+b+d+e)*.25;
 float edge=max(length(a-b),length(d-e));
 float mask=sharpen.w>0.?smoothstep(sharpen.w*.12,sharpen.w*.12+.06,edge):1.;
 c+=(original-avg)*sharpen.x*(.6+.8*sharpen.z)*mask;`:''}
 ${features.calibration?`
 float3 lin=pow(clamp(c,0.,1.),float3(2.2));
 c=pow(clamp(float3(dot(calR,lin),dot(calG,lin),dot(calB,lin)),0.,1.),float3(1./2.2));
 float shade=(1.-lum(c))*(1.-lum(c));
 c+=shadowTint*.08*shade*float3(.5,-1.,.5);`:''}
 return half4(mix(original,clamp(c,0.,1.),developAmount),source.a);
}
`;
}

function toneChannel(name:string,channel:string){
 const element=(index:number)=>`${name}[${index>>2}].${'xyzw'[index&3]}`;
 const terms=Array.from({length:toneNodes-1},(_,index)=>`${element(index+1)}*clamp(t.${channel}-${index}.,0.,1.)`);
 return `${element(0)}+${terms.join('+')}`;
}

/** Lightroom's eight HSL bands; neighbouring lanes overlap linearly so the weights always sum to one. */
const bandCenters=[0,30,60,120,180,240,270,300].map(degrees=>degrees/360);
const laneWeights=(()=>{
 const lanes=bandCenters.map((center,index)=>{
  const left=(center-bandCenters[(index+7)%8]+1)%1,right=(bandCenters[(index+1)%8]-center+1)%1;
  return `lane(h,${center.toFixed(6)},${left.toFixed(6)},${right.toFixed(6)})`;
 });
 return `float h=hue(P);\n float4 wA=float4(${lanes.slice(0,4).join(',')});\n float4 wB=float4(${lanes.slice(4).join(',')});`;
})();

export function developPostSource(features:PostFeatures){
 return `
uniform shader graded;
uniform float2 developSize;
uniform float developAmount;
${features.tone?'uniform float4 toneM[5];\nuniform float4 toneR[5];\nuniform float4 toneG[5];\nuniform float4 toneB[5];':''}
${features.hsl?'uniform float4 hueA;\nuniform float4 hueB;\nuniform float4 satA;\nuniform float4 satB;\nuniform float4 lumA;\nuniform float4 lumB;\nuniform float2 presence;':''}
${features.mixer?'uniform float4 mixerA;\nuniform float4 mixerB;':''}
${features.grade?'uniform float4 gradeS;\nuniform float4 gradeM;\nuniform float4 gradeH;\nuniform float4 gradeG;\nuniform float3 gradeMix;':''}
${features.vignette?'uniform float4 vignetteA;\nuniform float vignetteHighlights;':''}
${features.grain?'uniform float3 grainA;':''}
${shared}
float hue(float3 c){
 float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),d=hi-lo;
 float k=max(d,.00001);
 float h=hi==c.r?(c.g-c.b)/k:hi==c.g?(c.b-c.r)/k+2.:(c.r-c.g)/k+4.;
 return d<.00001?0.:fract(h/6.);
}
const float3x3 toPro=float3x3(.529136,.098356,.016876,.330077,.87344,.117686,.140787,.028204,.865438);
const float3x3 fromPro=float3x3(2.034921,-.228871,-.008558,-.727598,1.231782,-.153315,-.307323,-.002911,1.161873);
float lane(float h,float center,float left,float right){float d=fract(h-center+.5)-.5;return max(0.,d<0.?1.+d/left:1.-d/right);}
half4 main(float2 p){
 float4 source=graded.eval(p);
 float3 c=source.rgb/max(source.a,.0001);
 float3 original=c;
 float2 uv=p/developSize;
 ${features.tone?`
 // Like Lightroom, the master curve maps the brightest and darkest channels and keeps the middle one in proportion,
 // so a flat stretch of the curve fades colour instead of turning it.
 float3 x=clamp(c,0.,1.);
 float3 t=x*${toneNodes-1}.;
 float3 mapped=float3(${toneChannel('toneM','r')},${toneChannel('toneM','g')},${toneChannel('toneM','b')});
 float xhi=max(x.r,max(x.g,x.b)),xlo=min(x.r,min(x.g,x.b));
 float yhi=x.r==xhi?mapped.r:x.g==xhi?mapped.g:mapped.b,ylo=x.r==xlo?mapped.r:x.g==xlo?mapped.g:mapped.b;
 t=clamp(ylo+(yhi-ylo)*(x-xlo)/max(xhi-xlo,.00001),0.,1.)*${toneNodes-1}.;
 c=float3(${toneChannel('toneR','r')},${toneChannel('toneG','g')},${toneChannel('toneB','b')});`:''}
 ${features.hsl||features.mixer?`
 float3 m=clamp(c,0.,1.);
 float chroma=max(m.r,max(m.g,m.b))-min(m.r,min(m.g,m.b));
 // Lightroom measures and turns hue in linear ProPhoto RGB, where sky blues sit well inside its Blue band.
 float3 P=toPro*pow(m,float3(2.2));
 ${laneWeights}`:''}
 ${features.hsl?`
 float strength=sqrt(clamp(chroma*5.-.1,0.,1.));
 float hi=max(P.r,max(P.g,P.b)),lo=min(P.r,min(P.g,P.b));
 float turned=fract(h+dot(wA,hueA)+dot(wB,hueB))*6.;
 float sv=hi>0.?(hi-lo)/hi:0.;
 float3 Q=hi*mix(float3(1.),clamp(float3(abs(turned-3.)-1.,2.-abs(turned-2.),2.-abs(turned-4.)),0.,1.),sv);
 float yQ=dot(Q,float3(.28804,.71187,.00009));
 // Raising vibrance spares skin, which sits in the orange lane; lowering it mutes every colour.
 float vibrance=presence.y*(presence.y>0.?1.-wA.y:1.);
 Q=max(yQ+(Q-yQ)*max(0.,1.+dot(wA,satA)+dot(wB,satB)+presence.x+vibrance),0.);
 Q*=exp2((dot(wA,lumA)+dot(wB,lumB))*strength);
 c=pow(max(fromPro*Q,0.),float3(1./2.2));`:''}
 ${features.mixer?`
 float shift=dot(wA,mixerA)+dot(wB,mixerB);
 c=float3(lum(m)+shift*chroma*.35);`:''}
 ${features.grade?`
 float yb=pow(clamp(lum(c),0.,1.),gradeMix.x);
 float ws=pow(1.-yb,gradeMix.y),wh=pow(yb,gradeMix.y),wm=pow(4.*yb*(1.-yb),gradeMix.y);
 c+=gradeS.rgb*ws+gradeM.rgb*wm+gradeH.rgb*wh+gradeG.rgb+(gradeS.a*ws+gradeM.a*wm+gradeH.a*wh+gradeG.a);`:''}
 ${features.vignette?`
 float2 q=(uv-.5)*2.;
 float aspect=developSize.x/developSize.y;
 q.x*=mix(1.,aspect,clamp(vignetteA.z,0.,1.));
 float power=2.+max(-vignetteA.z,0.)*6.;
 float reach=pow(pow(abs(q.x),power)+pow(abs(q.y),power),1./power);
 float start=.06+vignetteA.y*.9;
 float fall=smoothstep(start,start+.32+vignetteA.w*1.1,reach);
 float protect=1.-vignetteHighlights*smoothstep(.6,1.,lum(c));
 c=vignetteA.x<0.?c*max(0.,1.+vignetteA.x*1.22*fall*protect):c+(1.-c)*min(1.,vignetteA.x*1.22*fall);`:''}
 ${features.grain?`
 float2 g=p/max(developSize.x,developSize.y);
 float cells=mix(1400.,250.,grainA.y);
 float fine=hash(floor(g*cells))-.5,coarse=hash(floor(g*cells*.5)+31.)-.5;
 float y=clamp(lum(c),0.,1.);
 c+=mix((fine+coarse)*.5,fine,grainA.z)*grainA.x*.22*(.3+2.8*y*(1.-y));`:''}
 c=mix(original,clamp(c,0.,1.),developAmount);
 return half4(c*source.a,source.a);
}
`;
}

const lumOf=(rgb:number[])=>.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
function hueToRgb(degrees:number){
 const h=((degrees%360)+360)%360/60;
 const x=1-Math.abs(h%2-1);
 return h<1?[1,x,0]:h<2?[x,1,0]:h<3?[0,1,x]:h<4?[0,x,1]:h<5?[x,0,1]:[1,0,x];
}
const fromProPhoto=[[2.034921,-.727598,-.307323],[-.228871,1.231782,-.002911],[-.008558,-.153315,1.161873]];
/** Lightroom picks grading hues in ProPhoto RGB, so the tint is turned into sRGB before it is applied. */
function region([hue,sat,lum]:Triple){
 const pro=hueToRgb(hue);
 const rgb=fromProPhoto.map(row=>row[0]*pro[0]+row[1]*pro[1]+row[2]*pro[2]);
 const y=lumOf(rgb),spread=Math.max(...rgb)-Math.min(...rgb);
 return [...rgb.map(value=>(value-y)/spread*sat/100*.3),lum/100*.2];
}

const toProPhoto=[[.529136,.330077,.140787],[.098356,.87344,.028204],[.016876,.117686,.865438]];
const multiply=(a:number[][],b:number[][])=>a.map(row=>b[0].map((_,column)=>row.reduce((total,value,index)=>total+value*b[index][column],0)));

/**
 * Calibration moves each ProPhoto primary toward its neighbours and away from grey, keeping white neutral, after white
 * balance. Lightroom calibrates in a wide camera space, so moving the red primary also turns skin and the blue primary
 * reaches into warm tones.
 */
export function calibrationMatrix(develop:Develop){
 const calibration=develop.calibration??{shadowTint:0,red:[0,0],green:[0,0],blue:[0,0]},balance=develop.balance??[1,1,1];
 const reach=.4;
 const primary=(base:number[],[hue,sat]:[number,number],positive:number[],negative:number[])=>{
  // Turning toward one neighbour also moves away from the other, which is what turns skin yellow or pink in Lightroom.
  const [toward,away]=hue>=0?[positive,negative]:[negative,positive];
  const shifted=base.map((value,index)=>value+(toward[index]-away[index]*.55)*Math.abs(hue)/100*reach);
  const grey=(shifted[0]+shifted[1]+shifted[2])/3;
  return shifted.map(value=>grey+(value-grey)*(1+sat/100));
 };
 const columns=[
  primary([1,0,0],calibration.red,[0,1,0],[0,0,1]),
  primary([0,1,0],calibration.green,[0,0,1],[1,0,0]),
  primary([0,0,1],calibration.blue,[1,0,0],[0,1,0]),
 ];
 const pro=[0,1,2].map(row=>{
  const values=columns.map(column=>column[row]);
  const sum=values.reduce((total,value)=>total+value,0)||1;
  return values.map(value=>value/sum);
 });
 // White balance runs first, so its gains scale the columns of the ProPhoto matrix.
 return multiply(multiply(fromProPhoto,pro.map(row=>row.map((value,column)=>value*balance[column]))),toProPhoto);
}

/** Brightest point of the dark channel in the wide blur, as RGB 0..1. */
export function estimateAirlight(pixels:ArrayLike<number>,scale=255):[number,number,number]{
 let best=-1,color:[number,number,number]=[.95,.95,.95];
 for(let index=0;index+2<pixels.length;index+=4){
  const r=pixels[index]/scale,g=pixels[index+1]/scale,b=pixels[index+2]/scale;
  const dark=Math.min(r,g,b);
  if(dark>best){best=dark;color=[r,g,b];}
 }
 return color.map(value=>Math.max(.7,Math.min(1,value))) as [number,number,number];
}

/**
 * `scale` is the rendered long edge over the photo's long edge. Sharpening radii are in photo pixels, so small previews
 * sample closer and fade the effect instead of drawing halos that the export would not have.
 */
export function developPreUniforms(develop:Develop,features:PreFeatures,scale:number,airlight:[number,number,number]=[.95,.95,.95]){
 const values:Record<string,number[]>={developAmount:[develop.amount/100]};
 if(features.detail){
  values.detailA=[develop.texture/100,develop.clarity/100,develop.dehaze/100,0];
  values.noise=[develop.noise.luminance/100,develop.noise.color/100];
  values.airlight=airlight;
 }
 if(features.sharpen&&develop.sharpen){
  const sharpen=develop.sharpen;
  values.sharpen=[sharpen.amount/150*1.6*Math.min(1,scale*2),Math.max(.5,sharpen.radius*scale),sharpen.detail/100,sharpen.masking/100];
 }
 if(features.calibration){
  const [r,g,b]=calibrationMatrix(develop);
  Object.assign(values,{calR:r,calG:g,calB:b,shadowTint:[(develop.calibration?.shadowTint??0)/100]});
 }
 return values;
}

export function developPostUniforms(develop:Develop,features:PostFeatures,width:number,height:number){
 const values:Record<string,number[]>={developSize:[width,height],developAmount:[develop.amount/100]};
 if(features.tone&&develop.tone){
  const pack=(curve:number[])=>[curve[0],...curve.slice(1).map((value,index)=>value-curve[index]),0,0,0];
  Object.assign(values,{toneM:pack(develop.tone.master),toneR:pack(develop.tone.r),toneG:pack(develop.tone.g),toneB:pack(develop.tone.b)});
 }
 if(features.hsl){
  const hsl=develop.hsl??Array.from({length:24},()=>0);
  values.presence=[(develop.presence?.saturation??0)/100,(develop.presence?.vibrance??0)/100];
  // Fitted to Lightroom renders: ±100 hue turns about 38° in ProPhoto, saturation ±100 removes or doubles colour,
  // and luminance ±100 is about 1.25 stops of linear light.
  const column=(offset:number,scale:number)=>[0,1,2,3,4,5,6,7].map(band=>hsl[band*3+offset]*scale);
  const hue=column(0,38/360/100),sat=column(1,1/100),lum=column(2,1.25/100);
  Object.assign(values,{hueA:hue.slice(0,4),hueB:hue.slice(4),satA:sat.slice(0,4),satB:sat.slice(4),lumA:lum.slice(0,4),lumB:lum.slice(4)});
 }
 if(features.mixer&&develop.mixer){
  const mixer=develop.mixer.map(value=>value/100);
  Object.assign(values,{mixerA:mixer.slice(0,4),mixerB:mixer.slice(4,8)});
 }
 if(features.grade&&develop.grade){
  const grade=develop.grade;
  Object.assign(values,{gradeS:region(grade.shadow),gradeM:region(grade.midtone),gradeH:region(grade.highlight),gradeG:region(grade.global),
   gradeMix:[2**(-grade.balance/100),2.5+(1-2.5)*grade.blending/100,1]});
 }
 if(features.vignette&&develop.vignette){
  const vignette=develop.vignette;
  Object.assign(values,{vignetteA:[vignette.amount/100,vignette.midpoint/100,vignette.roundness/100,vignette.feather/100],vignetteHighlights:[vignette.highlights/100]});
 }
 if(features.grain&&develop.grain){
  const grain=develop.grain;
  values.grainA=[grain.amount/100,grain.size/100,grain.roughness/100];
 }
 return values;
}

export function developStages(develop:Develop|undefined,composed:boolean){
 const features=developFeatures(develop);
 // A composition mixes two photos, but the detail blurs are built from the first one only.
 const pre:PreFeatures={calibration:features.calibration,sharpen:features.sharpen,detail:features.detail&&!composed};
 const post:PostFeatures={tone:features.tone,hsl:features.hsl,mixer:features.mixer,grade:features.grade,vignette:features.vignette,grain:features.grain};
 return {pre,post};
}
