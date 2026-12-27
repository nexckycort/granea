import {bounded,isObject} from '../lib/validate';
export const toneNodes=17;
export type Triple=[number,number,number];
/** `master` is applied preserving hue, as Lightroom does, and then each channel curve on its own. */
export type ToneCurves={master:number[];r:number[];g:number[];b:number[]};
export type ColorGrade={shadow:Triple;midtone:Triple;highlight:Triple;global:Triple;blending:number;balance:number};
/** `shadowTint` is stored but not rendered: Lightroom ignores it on JPEG and HEIC, where it leaves the photo untouched. */
export type Calibration={shadowTint:number;red:[number,number];green:[number,number];blue:[number,number]};
export type Sharpen={amount:number;radius:number;detail:number;masking:number};
export type DevelopVignette={amount:number;midpoint:number;roundness:number;feather:number;highlights:number};
export type DevelopGrain={amount:number;size:number;roughness:number};
/** Lightroom develop settings that the base edit cannot express. Rendered before and after the base shader. */
export type Develop={
 amount:number;
 tone?:ToneCurves;
 /** Linear ProPhoto channel gains for Lightroom's white balance, applied before every other step. */
 balance?:Triple;
 grade?:ColorGrade;
 calibration?:Calibration;
 /** Lightroom HSL as hue, saturation and luminance per band, Red to Magenta, each ±100. */
 hsl?:number[];
 /** Absent on older imports, which retain the original saturation and luminance model. */
 warmHsl?:true;
 /** Lightroom vibrance and saturation, each ±100, rendered with HSL in ProPhoto RGB. */
 presence?:{vibrance:number;saturation:number};
 mixer?:number[];
 texture:number;clarity:number;dehaze:number;
 noise:{luminance:number;color:number};
 sharpen?:Sharpen;
 vignette?:DevelopVignette;
 grain?:DevelopGrain;
};

export const neutralDevelop=():Develop=>({amount:100,texture:0,clarity:0,dehaze:0,noise:{luminance:0,color:0}});

const pair=(value:unknown):[number,number]=>Array.isArray(value)?[bounded(value[0],-100,100,0),bounded(value[1],-100,100,0)]:[0,0];
const triple=(value:unknown):Triple=>Array.isArray(value)?[bounded(value[0],0,360,0),bounded(value[1],0,100,0),bounded(value[2],-100,100,0)]:[0,0,0];
function samples(value:unknown){
 if(!Array.isArray(value)||value.length!==toneNodes)return undefined;
 return value.map((point,index)=>bounded(point,0,1,index/(toneNodes-1)));
}

export function validateDevelop(value:unknown):Develop|undefined{
 if(!isObject(value))return undefined;
 const develop:Develop={
  amount:bounded(value.amount,0,100,100),
  texture:bounded(value.texture,-100,100,0),clarity:bounded(value.clarity,-100,100,0),dehaze:bounded(value.dehaze,-100,100,0),
  noise:{luminance:bounded(isObject(value.noise)?value.noise.luminance:0,0,100,0),color:bounded(isObject(value.noise)?value.noise.color:0,0,100,0)},
 };
 if(isObject(value.tone)){
  const r=samples(value.tone.r),g=samples(value.tone.g),b=samples(value.tone.b);
  const master=samples(value.tone.master)??Array.from({length:toneNodes},(_,index)=>index/(toneNodes-1));
  if(r&&g&&b)develop.tone={master,r,g,b};
 }
 if(Array.isArray(value.balance)&&value.balance.length===3)develop.balance=value.balance.map(gain=>bounded(gain,.05,8,1)) as Triple;
 if(isObject(value.grade)){
  const grade=value.grade;
  develop.grade={shadow:triple(grade.shadow),midtone:triple(grade.midtone),highlight:triple(grade.highlight),global:triple(grade.global),
   blending:bounded(grade.blending,0,100,100),balance:bounded(grade.balance,-100,100,0)};
 }
 if(isObject(value.calibration)){
  const calibration=value.calibration;
  develop.calibration={shadowTint:bounded(calibration.shadowTint,-100,100,0),red:pair(calibration.red),green:pair(calibration.green),blue:pair(calibration.blue)};
 }
 if(Array.isArray(value.hsl)&&value.hsl.length===24)develop.hsl=value.hsl.map(entry=>bounded(entry,-100,100,0));
 if(value.warmHsl===true&&develop.hsl)develop.warmHsl=true;
 if(isObject(value.presence))develop.presence={vibrance:bounded(value.presence.vibrance,-100,100,0),saturation:bounded(value.presence.saturation,-100,100,0)};
 if(Array.isArray(value.mixer)&&value.mixer.length===8)develop.mixer=value.mixer.map(weight=>bounded(weight,-200,300,0));
 if(isObject(value.sharpen)){
  const sharpen=value.sharpen;
  develop.sharpen={amount:bounded(sharpen.amount,0,150,0),radius:bounded(sharpen.radius,.5,3,1),detail:bounded(sharpen.detail,0,100,25),masking:bounded(sharpen.masking,0,100,0)};
 }
 if(isObject(value.vignette)){
  const vignette=value.vignette;
  develop.vignette={amount:bounded(vignette.amount,-100,100,0),midpoint:bounded(vignette.midpoint,0,100,50),roundness:bounded(vignette.roundness,-100,100,0),
   feather:bounded(vignette.feather,0,100,50),highlights:bounded(vignette.highlights,0,100,0)};
 }
 if(isObject(value.grain)){
  const grain=value.grain;
  develop.grain={amount:bounded(grain.amount,0,100,0),size:bounded(grain.size,0,100,25),roughness:bounded(grain.roughness,0,100,50)};
 }
 return develop;
}

export function scaleDevelop(develop:Develop|undefined,scale:number){
 return develop&&{...develop,amount:develop.amount*scale};
}

export type DevelopFeatures={calibration:boolean;sharpen:boolean;detail:boolean;tone:boolean;hsl:boolean;mixer:boolean;grade:boolean;vignette:boolean;grain:boolean};

export function developFeatures(develop:Develop|undefined):DevelopFeatures{
 const on=!!develop&&develop.amount>0;
 const calibration=develop?.calibration;
 return {
  calibration:on&&(!!develop.balance?.some(gain=>gain!==1)||
   !!calibration&&[calibration.red,calibration.green,calibration.blue].some(([hue,sat])=>hue!==0||sat!==0)),
  sharpen:on&&!!develop.sharpen&&develop.sharpen.amount>0,
  detail:on&&(develop.texture!==0||develop.clarity!==0||develop.dehaze!==0||develop.noise.luminance>0||develop.noise.color>0),
  tone:on&&!!develop.tone,
  hsl:on&&(!!develop.hsl||!!develop.presence&&(develop.presence.vibrance!==0||develop.presence.saturation!==0)),
  mixer:on&&!!develop.mixer,
  grade:on&&!!develop.grade,
  vignette:on&&!!develop.vignette&&develop.vignette.amount!==0,
  grain:on&&!!develop.grain&&develop.grain.amount>0,
 };
}
