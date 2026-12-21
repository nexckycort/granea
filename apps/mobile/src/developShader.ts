import {developFeatures,toneNodes,type Develop,type DevelopFeatures,type Triple} from './develop';

export type PreFeatures=Pick<DevelopFeatures,'calibration'|'sharpen'|'detail'>;
export type PostFeatures=Pick<DevelopFeatures,'tone'|'hsl'|'mixer'|'grade'|'vignette'|'grain'>&{warmHsl?:boolean};

/** Blurred copies of the photo used by texture, clarity, dehaze and noise reduction. Radii are relative to the long edge. */
export const detailTextures={soft:{maxEdge:800,sigma:.0025},wide:{maxEdge:160,sigma:.025}} as const;

const shared=`
float lum(float3 c){return dot(c,float3(.2126,.7152,.0722));}
float hash(float2 cell){return fract(sin(dot(cell,float2(12.9898,78.233)))*43758.5453);}
const float3x3 toPro=float3x3(.529136,.098356,.016876,.330077,.87344,.117686,.140787,.028204,.865438);
const float3x3 fromPro=float3x3(2.034921,-.228871,-.008558,-.727598,1.231782,-.153315,-.307323,-.002911,1.161873);
const float3 proY=float3(.28804,.71187,.00009);
float3 decode(float3 c){return mix(c/12.92,pow((c+.055)/1.055,float3(2.4)),step(.04045,c));}
float3 encode(float3 c){return mix(c*12.92,1.055*pow(c,float3(1./2.4))-.055,step(.0031308,c));}
`;

export function hasPre(features:PreFeatures){return features.calibration||features.sharpen||features.detail;}
export function hasPost(features:PostFeatures){return features.tone||features.hsl||features.mixer||features.grade||features.vignette||features.grain;}

const preKeys=['calibration','sharpen','detail'] as const;
const postKeys=['tone','hsl','warmHsl','mixer','grade','vignette','grain'] as const;
export function preKey(features:PreFeatures){return preKeys.filter(key=>features[key]).join(',');}
export function postKey(features:PostFeatures){return postKeys.filter(key=>features[key]).join(',');}

export function developPreSource(features:PreFeatures){
 return `
uniform shader photo;
${features.detail?'uniform shader soft;\nuniform shader wide;\nuniform float4 detailA;\nuniform float2 noise;\nuniform float3 airlight;':''}
${features.sharpen?'uniform float4 sharpen;':''}
${features.calibration?'uniform float3 calR;\nuniform float3 calG;\nuniform float3 calB;\nuniform float3 balance;':''}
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
 // Fitted to Lightroom: clarity is a modest local contrast, and raising it also darkens the midtones a little.
 c+=local/(1.+abs(local)*4.)*detailA.y*.5-max(detailA.y,0.)*.025*mid;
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
 float3 P=toPro*decode(clamp(c,0.,1.));
 // Lightroom rolls each white balance gain off toward white instead of clipping the channel.
 // Single precision cannot hold the exact form near a gain of one, so small rates use its first-order series.
 float3 rate=max(balance,.05);
 P=mix(P*(1.+balance*(1.-P)*.5),(1.-exp(-rate*P))/(1.-exp(-rate)),step(.05,balance));
 c=encode(clamp(float3(dot(calR,P),dot(calG,P),dot(calB,P)),0.,1.));`:''}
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
${features.grade?'uniform float3 gradeS;\nuniform float3 gradeM;\nuniform float3 gradeH;\nuniform float3 gradeG;\nuniform float4 gradeLum;\nuniform float2 gradeMix;':''}
${features.vignette?'uniform float4 vignetteA;\nuniform float vignetteHighlights;':''}
${features.grain?'uniform float3 grainA;':''}
${shared}
float hue(float3 c){
 float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),d=hi-lo;
 float k=max(d,.00001);
 float h=hi==c.r?(c.g-c.b)/k:hi==c.g?(c.b-c.r)/k+2.:(c.r-c.g)/k+4.;
 return d<.00001?0.:fract(h/6.);
}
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
 float hi=max(P.r,max(P.g,P.b)),lo=min(P.r,min(P.g,P.b));
 float turned=fract(h+dot(wA,hueA)+dot(wB,hueB))*6.;
 float sv=hi>0.?(hi-lo)/hi:0.;
 float3 Q=hi*mix(float3(1.),clamp(float3(abs(turned-3.)-1.,2.-abs(turned-2.),2.-abs(turned-4.)),0.,1.),sv);
 float yQ=dot(Q,proY);
 // Fitted to Lightroom: raising vibrance lifts muted colours most and darkens blues, lowering it also darkens warm tones.
 float bandSat=max(0.,1.+dot(wA,satA)+dot(wB,satB));
 float rise=pow(max(presence.y,0.),1.56);
 float vibrance=presence.y>0.?3.7*rise*exp(-3.*sv*min(1.,bandSat)):presence.y*(1.1+.2*presence.y);
 float strength=sqrt(clamp(chroma*5.-.1,0.,1.))*min(1.,bandSat*bandSat);
 ${features.warmHsl?`
 // Warm Lightroom references desaturate around the channel mean before global presence.
 float pivot=dot(Q,float3(1./3.));
 Q=pivot+(Q-pivot)*bandSat;
 yQ=dot(Q,proY);
 float warm=wA.x+wA.y+wA.z;
 float shade=presence.y>0.?1.-rise*(.05+.6*sv)*(wB.x+wB.y+wB.z):1.-pow(max(-presence.y,0.),1.5)/.85*(.15+.2*warm);
 Q=max(yQ+(Q-yQ)*(1.+presence.x)*(presence.y>0.?1.+vibrance:1.),0.);
 if(presence.y<0.){
  float y=dot(Q,proY);
  Q=max(y+(Q-y)*max(0.,1.+vibrance),0.);
 }
 c=pow(max(fromPro*(Q*shade),0.),float3(1./2.2));
 // On saturated reds through yellows the luminance slider also moves the weaker channels.
 float delta=exp2((dot(wA,lumA)+dot(wB,lumB))*strength/2.2)-1.;
 c=max(c+delta*mix(c,float3(max(c.r,max(c.g,c.b))),warm*sv),0.);`:`
 float shade=presence.y>0.?1.-rise*(.05+.6*sv)*(wB.x+wB.y+wB.z):1.+presence.y*(.15+.2*(wA.x+wA.y+wA.z));
 Q=max(yQ+(Q-yQ)*bandSat*(1.+presence.x)*max(0.,1.+vibrance),0.)*shade;
 // Band luminance follows the colour that is left: a band that was also desaturated barely changes brightness.
 Q*=exp2((dot(wA,lumA)+dot(wB,lumB))*strength);
 c=pow(max(fromPro*Q,0.),float3(1./2.2));`}`:''}
 ${features.mixer?`
 float shift=dot(wA,mixerA)+dot(wB,mixerB);
 c=float3(lum(m)+shift*chroma*.35);`:''}
 ${features.grade?`
 // Lightroom grades with channel gains in linear ProPhoto and then restores the luminance the pixel had.
 float3 G=toPro*pow(clamp(c,0.,1.),float3(2.2));
 float gy=dot(G,proY);
 float yb=pow(clamp(pow(gy,.47),0.,1.),gradeMix.x);
 float ws=pow(1.-yb,gradeMix.y),wh=pow(yb,gradeMix.y),wm=pow(4.*yb*(1.-yb),1.41);
 G*=exp(gradeS*ws+gradeM*wm+gradeH*wh+gradeG);
 G*=gy/max(dot(G,proY),.000001);
 c=pow(clamp(fromPro*G,0.,1.),float3(1./2.2));
 float gl=clamp(lum(c),0.,1.);
 c*=exp(gradeLum.x*pow(1.-gl,5.));
 c=1.-(1.-c)*exp(-gradeLum.z*pow(gl,2.3));
 c+=gradeLum.y*gl*gl*gl*pow(1.-gl,2.4)+gradeLum.w*pow(4.*gl*(1.-gl),.8);`:''}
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

function hueToRgb(degrees:number){
 const h=((degrees%360)+360)%360/60;
 const x=1-Math.abs(h%2-1);
 return h<1?[1,x,0]:h<2?[x,1,0]:h<3?[0,1,x]:h<4?[0,x,1]:h<5?[x,0,1]:[1,0,x];
}
const fromProPhoto=[[2.034921,-.727598,-.307323],[-.228871,1.231782,-.002911],[-.008558,-.153315,1.161873]];
/**
 * A grading wheel as log gains on the linear ProPhoto channels, fitted to Lightroom renders. Shadows tint harder than
 * highlights at the same saturation and midtones softer.
 */
function region([hue,sat]:Triple,strength:number){
 const reach=1.2*strength*(sat/100)**1.14;
 return hueToRgb(hue).map(value=>value*reach);
}
/** Exponent of the shadow and highlight weights: tight regions at blending 0, almost the whole range at 100. */
const gradeFalloff=(blending:number)=>blending<=50?3-.6*blending/50:2.4-2*(blending-50)/50;

const multiply=(a:number[][],b:number[][])=>a.map(row=>b[0].map((_,column)=>row.reduce((total,value,index)=>total+value*b[index][column],0)));

/**
 * Calibration moves each ProPhoto primary toward its neighbours and away from grey, keeping white neutral. The matrix
 * takes linear ProPhoto, after white balance, to linear sRGB. Lightroom calibrates in a wide camera space, so moving
 * the red primary also turns skin and the blue primary reaches into warm tones.
 */
export function calibrationMatrix(develop:Develop){
 const calibration=develop.calibration??{shadowTint:0,red:[0,0],green:[0,0],blue:[0,0]};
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
 return multiply(fromProPhoto,pro);
}

/** Rate of the roll-off `(1-exp(-k x))/(1-exp(-k))` whose slope at black is the white balance gain. */
export function balanceRolloff(gain:number){
 let low=0,high=40;
 for(let step=0;step<40;step++){const k=(low+high)/2;if(k/(1-Math.exp(-k))<gain)low=k;else high=k;}
 return low;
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
  Object.assign(values,{calR:r,calG:g,calB:b,balance:(develop.balance??[1,1,1]).map(balanceRolloff)});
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
  Object.assign(values,{gradeS:region(grade.shadow,1.51),gradeM:region(grade.midtone,.67),gradeH:region(grade.highlight,1),gradeG:region(grade.global,.9),
   gradeLum:[grade.shadow[2]*.016,grade.midtone[2]*.0413,grade.highlight[2]*.0046,grade.global[2]*.000915],
   gradeMix:[2**(-grade.balance/100*3.5),gradeFalloff(grade.blending)]});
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
 const post:PostFeatures={tone:features.tone,hsl:features.hsl,warmHsl:develop?.warmHsl,mixer:features.mixer,grade:features.grade,vignette:features.vignette,grain:features.grain};
 return {pre,post};
}
