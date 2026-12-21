import {composeToneCurves,namedCurves,parametricCurve,pointCurve} from './lightroom-curve';
import {defaultProfiles,monochromeProfile,type LightroomSettings,type LightroomValue} from './lightroom-file';
import {basicToneCurve,whiteBalanceGains,type BasicTone} from './lightroom-tone';
import {neutralDevelop,type ColorGrade,type Develop,type Triple} from '../editor/develop';
import {freshEdit,uid,type Edit,type Recipe} from '../editor/model';

export type ImportReport={approximated:string[];unsupported:string[]};

/** Lightroom applies 25 to raw photos by default, which has no visible effect on JPEG or HEIC. */
const colorNoiseDefault=25;
/** Settings older process versions wrote; read only when the 2012 key is absent. */
const legacyKeys=['Exposure','Brightness','Contrast','HighlightRecovery','FillLight','Shadows','Clarity'];
const lightroomBands=['Red','Orange','Yellow','Green','Aqua','Blue','Purple','Magenta'] as const;

const ignoredKeys=new Set(['PresetType','Cluster','UUID','CameraModelRestriction','Copyright','ContactInfo','Version','ProcessVersion',
 'HasSettings','Name','ShortName','SortName','Group','Description','RequiresRGBTables','WhiteBalance','OverrideLookVignette',
 'ToneCurveName','ToneCurveName2012','ParametricShadowSplit','ParametricMidtoneSplit','ParametricHighlightSplit','ConvertToGrayscale',
 'Treatment','AlreadyApplied','CameraProfile','CameraProfileDigest','LuminanceNoiseReductionDetail','LuminanceNoiseReductionContrast',
 'ColorNoiseReductionDetail','ColorNoiseReductionSmoothness','GrainSeed','PostCropVignetteStyle','AutoTone','AutoExposure','AutoContrast',
 'AutoBrightness','AutoShadows','HDREditMode','EnableCalibration','EnableColorAdjustments','EnableDetail','EnableEffects','EnableGrayscaleMix',
 'EnableLensCorrections','EnableRedEye','EnableRetouch','EnableSharpening','EnableSplitToning','EnableToneCurve','EnableTransform',
 'EnableCircularGradientBasedCorrections','EnableGradientBasedCorrections','EnablePaintBasedCorrections','EnableMaskGroupBasedCorrections',
 'Look','LookTable','RGBTable','CurveRefineSaturation','LensProfileSetup','PostCropVignetteStyle','ToneMapStrength','SDRBrightness','SDRContrast','SDRHighlights','SDRShadows','SDRWhites','SDRBlend']);
/** Lens corrections, geometry and crop stay with the photo, like every Granea preset. */
const geometryKeys=/^(Lens|Crop|HasCrop|Perspective|Upright|Defringe|AutoLateralCA|ChromaticAberration|Orientation|AutoWhiteVersion)/;
const localKeys=/BasedCorrections$|^RetouchAreas$|^RetouchInfo$|^RedEyeInfo$|^SpotRemoval/;

export function lightroomRecipe(settings:LightroomSettings,fallbackName:string):{recipe:Recipe;report:ImportReport}{
 const values=settings.values;
 const used=new Set<string>();
 const approximated=new Set<string>();
 const unsupported=new Set<string>();
 const get=(key:string):LightroomValue|undefined=>{used.add(key);return values[key];};
 const number=(key:string)=>{const value=get(key);return typeof value==='number'&&Number.isFinite(value)?value:undefined;};
 const bounded=(value:number,low=-100,high=100)=>{
  if(value<low||value>high){approximated.add('Valores fuera del rango de Granea');return Math.min(high,Math.max(low,value));}
  return value;
 };
 const legacy=(key:string)=>{const value=number(key);if(value!==undefined)approximated.add('Ajustes de Lightroom antiguos');return value;};
 const edit:Edit=freshEdit();
 const develop:Develop=neutralDevelop();
 for(const key of legacyKeys)used.add(key);

 const exposure=number('Exposure2012')??legacy('Exposure');
 const brightness=number('Exposure2012')===undefined?legacy('Brightness'):undefined;
 const contrast=number('Contrast2012')??((value=>value===undefined?undefined:value-25)(legacy('Contrast')));
 // Basic tone renders as Lightroom's measured curves in the develop stage, so the base sliders stay at zero.
 const basic:BasicTone={
  exposure:bounded((exposure??0)+((brightness??50)-50)/100,-5,5),
  contrast:bounded(contrast??0),
  highlights:bounded(number('Highlights2012')??-(legacy('HighlightRecovery')??0)),
  shadows:bounded(number('Shadows2012')??legacy('FillLight')??0),
  whites:bounded(number('Whites2012')??0),
  blacks:bounded(number('Blacks2012')??((value=>value===undefined?0:-(value-5))(legacy('Shadows')))),
 };

 const whiteBalance=get('WhiteBalance');
 const temperature=number('IncrementalTemperature'),tint=number('IncrementalTint');
 const kelvin=number('Temperature');
 used.add('Tint');
 if(temperature!==undefined||tint!==undefined){
  const balance=whiteBalanceGains(bounded(temperature??0),bounded(tint??0));
  if(balance)develop.balance=balance;
 }else if(kelvin!==undefined&&whiteBalance!=='As Shot'){
  // An absolute white point belongs to the author's raw photo; Lightroom does not apply it to JPEG or HEIC either.
  unsupported.add('Balance de blancos');
 }

 const profile=get('CameraProfile');
 const grayscale=get('ConvertToGrayscale')===true||get('Treatment')==='Black & White'||
  [profile,settings.look].some(name=>typeof name==='string'&&monochromeProfile.test(name));
 // Lightroom ignores saturation, vibrance and HSL in black and white, but presets keep their old values.
 const presence={vibrance:grayscale?0:bounded(number('Vibrance')??0),saturation:grayscale?0:bounded(number('Saturation')??0)};
 if(presence.vibrance||presence.saturation)develop.presence=presence;
 // Lightroom HSL runs after the tone curve and leaves near-neutral pixels alone, so it renders in the develop stage.
 const hsl=lightroomBands.flatMap(band=>[bounded(number('HueAdjustment'+band)??0),bounded(number('SaturationAdjustment'+band)??0),bounded(number('LuminanceAdjustment'+band)??0)]);
 if(!grayscale&&hsl.some(Boolean))develop.hsl=hsl;
 if(develop.hsl&&(temperature??0)>0)develop.warmHsl=true;
 if(grayscale)develop.mixer=lightroomBands.map(band=>bounded(number('GrayMixer'+band)??0,-200,300));
 else lightroomBands.forEach(band=>used.add('GrayMixer'+band));

 develop.texture=bounded(number('Texture')??0);
 develop.clarity=bounded(number('Clarity2012')??legacy('Clarity')??0);
 develop.dehaze=bounded(number('Dehaze')??0);
 develop.noise={luminance:bounded(number('LuminanceSmoothing')??0,0,100),
  color:bounded(Math.max(0,(number('ColorNoiseReduction')??0)-colorNoiseDefault)*100/(100-colorNoiseDefault),0,100)};
 const sharpness=number('Sharpness')??0;
 const sharpen={amount:bounded(sharpness,0,150),radius:bounded(number('SharpenRadius')??1,.5,3),
  detail:bounded(number('SharpenDetail')??25,0,100),masking:bounded(number('SharpenEdgeMasking')??0,0,100)};
 if(sharpness>0)develop.sharpen=sharpen;

 const calibration={shadowTint:bounded(number('ShadowTint')??0),
  red:[bounded(number('RedHue')??0),bounded(number('RedSaturation')??0)] as [number,number],
  green:[bounded(number('GreenHue')??0),bounded(number('GreenSaturation')??0)] as [number,number],
  blue:[bounded(number('BlueHue')??0),bounded(number('BlueSaturation')??0)] as [number,number]};
 if(calibration.shadowTint||[calibration.red,calibration.green,calibration.blue].flat().some(Boolean))develop.calibration=calibration;

 const vignette={amount:bounded(number('PostCropVignetteAmount')??0),midpoint:bounded(number('PostCropVignetteMidpoint')??50,0,100),
  roundness:bounded(number('PostCropVignetteRoundness')??0),feather:bounded(number('PostCropVignetteFeather')??50,0,100),
  highlights:bounded(number('PostCropVignetteHighlightContrast')??0,0,100)};
 const lens=number('VignetteAmount')??0;
 if(vignette.amount)develop.vignette=vignette;
 else if(lens){
  // Lens vignetting correction brightens or darkens the corners of the full frame.
  develop.vignette={amount:bounded(lens),midpoint:bounded(number('VignetteMidpoint')??50,0,100),roundness:0,feather:50,highlights:0};
  approximated.add('Viñeta de lente');
 }
 const grain={amount:bounded(number('GrainAmount')??0,0,100),size:bounded(number('GrainSize')??25,0,100),roughness:bounded(number('GrainFrequency')??50,0,100)};
 if(grain.amount)develop.grain=grain;

 const tone=toneCurves(get,number,basicToneCurve(basic)),grade=colorGrade(number);
 if(tone)develop.tone=tone;
 if(grade)develop.grade=grade;

 if(settings.extras.includes('look')||typeof profile==='string'&&!defaultProfiles.test(profile.trim()))unsupported.add('Perfil de color');
 if(settings.extras.includes('masks'))unsupported.add('Ajustes locales');
 const unknown:string[]=[];
 for(const [key,value] of Object.entries(values)){
  if(used.has(key)||ignoredKeys.has(key)||geometryKeys.test(key)||localKeys.test(key)||/^(Supports|Has|Enable)/.test(key))continue;
  if(value===true||typeof value==='number'&&value!==0)unknown.push(key);
 }
 for(const key of unknown.slice(0,8))unsupported.add(key);

 const empty=JSON.stringify(edit)===JSON.stringify(freshEdit())&&JSON.stringify(develop)===JSON.stringify(neutralDevelop());
 if(empty)throw new Error(unsupported.size?'Este preset solo usa ajustes que Granea no puede aplicar.':'Este preset no tiene ajustes para aplicar.');
 const developed=JSON.stringify(develop)===JSON.stringify(neutralDevelop())?undefined:develop;
 return {
  recipe:{id:uid(),name:(settings.name?.trim()||fallbackName.trim()||'Lightroom').slice(0,80),description:'Importado de Lightroom',
   category:settings.group?.trim().slice(0,40)||undefined,strength:100,edit:{...edit,develop:developed}},
  report:{approximated:[...approximated],unsupported:[...unsupported]},
 };
}

function toneCurves(get:(key:string)=>LightroomValue|undefined,number:(key:string)=>number|undefined,basic:((x:number)=>number)|undefined){
 const list=(key:string)=>{const value=get(key);return Array.isArray(value)?value:undefined;};
 const named=(key:string)=>{const value=get(key);return typeof value==='string'?namedCurves[value]:undefined;};
 const parametric=parametricCurve({shadows:number('ParametricShadows')??0,darks:number('ParametricDarks')??0,
  lights:number('ParametricLights')??0,highlights:number('ParametricHighlights')??0,
  splits:[number('ParametricShadowSplit')??25,number('ParametricMidtoneSplit')??50,number('ParametricHighlightSplit')??75]});
 const master=pointCurve(list('ToneCurvePV2012')??named('ToneCurveName2012')??list('ToneCurve')??named('ToneCurveName'));
 return composeToneCurves([basic,parametric,master],{r:pointCurve(list('ToneCurvePV2012Red')??list('ToneCurveRed')),
  g:pointCurve(list('ToneCurvePV2012Green')??list('ToneCurveGreen')),b:pointCurve(list('ToneCurvePV2012Blue')??list('ToneCurveBlue'))});
}

function colorGrade(number:(key:string)=>number|undefined):ColorGrade|undefined{
 const triple=(hue:string,sat:string,lum:string):Triple=>[
  Math.min(360,Math.max(0,number(hue)??0)),Math.min(100,Math.max(0,number(sat)??0)),Math.min(100,Math.max(-100,number(lum)??0))];
 const grade:ColorGrade={
  shadow:triple('SplitToningShadowHue','SplitToningShadowSaturation','ColorGradeShadowLum'),
  midtone:triple('ColorGradeMidtoneHue','ColorGradeMidtoneSat','ColorGradeMidtoneLum'),
  highlight:triple('SplitToningHighlightHue','SplitToningHighlightSaturation','ColorGradeHighlightLum'),
  global:triple('ColorGradeGlobalHue','ColorGradeGlobalSat','ColorGradeGlobalLum'),
  blending:Math.min(100,Math.max(0,number('ColorGradeBlending')??100)),
  balance:Math.min(100,Math.max(-100,number('SplitToningBalance')??0)),
 };
 const visible=[grade.shadow,grade.midtone,grade.highlight,grade.global].some(([,sat,lum])=>sat!==0||lum!==0);
 return visible?grade:undefined;
}

export function mergeReports(reports:readonly ImportReport[]):ImportReport{
 return {approximated:[...new Set(reports.flatMap(report=>report.approximated))],unsupported:[...new Set(reports.flatMap(report=>report.unsupported))]};
}
