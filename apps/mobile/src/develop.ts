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

const isObject=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const num=(value:unknown,low:number,high:number,fallback:number)=>
 typeof value==='number'&&Number.isFinite(value)?Math.min(high,Math.max(low,value)):fallback;
const pair=(value:unknown):[number,number]=>Array.isArray(value)?[num(value[0],-100,100,0),num(value[1],-100,100,0)]:[0,0];
const triple=(value:unknown):Triple=>Array.isArray(value)?[num(value[0],0,360,0),num(value[1],0,100,0),num(value[2],-100,100,0)]:[0,0,0];
function samples(value:unknown){
 if(!Array.isArray(value)||value.length!==toneNodes)return undefined;
 return value.map((point,index)=>num(point,0,1,index/(toneNodes-1)));
}

export function validateDevelop(value:unknown):Develop|undefined{
 if(!isObject(value))return undefined;
 const develop:Develop={
  amount:num(value.amount,0,100,100),
  texture:num(value.texture,-100,100,0),clarity:num(value.clarity,-100,100,0),dehaze:num(value.dehaze,-100,100,0),
  noise:{luminance:num(isObject(value.noise)?value.noise.luminance:0,0,100,0),color:num(isObject(value.noise)?value.noise.color:0,0,100,0)},
 };
 if(isObject(value.tone)){
  const r=samples(value.tone.r),g=samples(value.tone.g),b=samples(value.tone.b);
  const master=samples(value.tone.master)??Array.from({length:toneNodes},(_,index)=>index/(toneNodes-1));
  if(r&&g&&b)develop.tone={master,r,g,b};
 }
 if(Array.isArray(value.balance)&&value.balance.length===3)develop.balance=value.balance.map(gain=>num(gain,.05,8,1)) as Triple;
 if(isObject(value.grade)){
  const grade=value.grade;
  develop.grade={shadow:triple(grade.shadow),midtone:triple(grade.midtone),highlight:triple(grade.highlight),global:triple(grade.global),
   blending:num(grade.blending,0,100,100),balance:num(grade.balance,-100,100,0)};
 }
 if(isObject(value.calibration)){
  const calibration=value.calibration;
  develop.calibration={shadowTint:num(calibration.shadowTint,-100,100,0),red:pair(calibration.red),green:pair(calibration.green),blue:pair(calibration.blue)};
 }
 if(Array.isArray(value.hsl)&&value.hsl.length===24)develop.hsl=value.hsl.map(entry=>num(entry,-100,100,0));
 if(value.warmHsl===true&&develop.hsl)develop.warmHsl=true;
 if(isObject(value.presence))develop.presence={vibrance:num(value.presence.vibrance,-100,100,0),saturation:num(value.presence.saturation,-100,100,0)};
 if(Array.isArray(value.mixer)&&value.mixer.length===8)develop.mixer=value.mixer.map(weight=>num(weight,-200,300,0));
 if(isObject(value.sharpen)){
  const sharpen=value.sharpen;
  develop.sharpen={amount:num(sharpen.amount,0,150,0),radius:num(sharpen.radius,.5,3,1),detail:num(sharpen.detail,0,100,25),masking:num(sharpen.masking,0,100,0)};
 }
 if(isObject(value.vignette)){
  const vignette=value.vignette;
  develop.vignette={amount:num(vignette.amount,-100,100,0),midpoint:num(vignette.midpoint,0,100,50),roundness:num(vignette.roundness,-100,100,0),
   feather:num(vignette.feather,0,100,50),highlights:num(vignette.highlights,0,100,0)};
 }
 if(isObject(value.grain)){
  const grain=value.grain;
  develop.grain={amount:num(grain.amount,0,100,0),size:num(grain.size,0,100,25),roughness:num(grain.roughness,0,100,50)};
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
