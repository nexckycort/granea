import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'bun:test';
import {validateDevelop} from '../src/editor/develop';
import {extractXmpPacket,parseLightroomPreset,parseLrtemplate,parseXmpPreset} from '../src/presets/lightroom-file';
import {lightroomRecipe} from '../src/presets/lightroom-preset';
import {composeToneCurves,monotoneCurve,parametricCurve} from '../src/presets/lightroom-curve';
import {basicToneCurve,whiteBalanceGains} from '../src/presets/lightroom-tone';
import {scaleRecipe} from '../src/editor/model';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';

const presets=['retro','film','moody','alpine','beach'];
const fixture=(name:string)=>readFileSync(new URL(`./fixtures/lightroom/${name}`,import.meta.url),'utf8');
const imported=(name:string,format='xmp')=>lightroomRecipe(parseLightroomPreset(fixture(`${name}.${format}`)),name);

test('XMP and lrtemplate copies of each preset produce the same edit',()=>{
 for(const name of presets){
  const xmp=imported(name).recipe,lua=imported(name,'lrtemplate').recipe;
  assert.deepEqual(lua.edit,xmp.edit,name);
  assert.equal(lua.name,xmp.name);
 }
});

test('the retro preset maps its basic tone, curve and split toning',()=>{
 const {recipe,report}=imported('retro');
 const {edit}=recipe;
 assert.equal(recipe.name,'Retro');
 assert.equal(recipe.category,'Granea test fixtures');
 // Basic tone, white balance and presence render in the develop stage, so the base sliders stay neutral.
 assert.ok([edit.exposure,edit.contrast,edit.highlights,edit.shadows,edit.whites,edit.blacks,edit.temperature,edit.tint,edit.vibrance,edit.saturation].every(value=>value===0));
 assert.ok(Object.values(edit.hsl).flat().every(value=>value===0));
 const develop=edit.develop!;
 assert.deepEqual(develop.balance,whiteBalanceGains(-10,-23));
 assert.deepEqual(develop.presence,{vibrance:10,saturation:10});
 assert.equal(develop.clarity,17);
 assert.deepEqual(develop.noise,{luminance:83,color:0});
 const tone=develop.tone!;
 assert.ok(tone.master[0]>.15&&tone.master[0]<.25,'lifted black point');
 assert.ok(tone.master[16]>.97,'lowered lights barely move white');
 assert.ok(tone.master.every((value,index)=>index===0||value>=tone.master[index-1]),'master curve keeps rising');
 const identity=Array.from({length:17},(_,index)=>index/16);
 assert.deepEqual([tone.r,tone.g,tone.b],[identity,identity,identity]);
 assert.deepEqual(develop.grade?.highlight,[64,43,0]);
 assert.equal(develop.grade?.blending,100);
 assert.equal(develop.calibration,undefined);
 assert.deepEqual(report,{approximated:[],unsupported:[]});
});

test('The film preset keeps separate channel curves and ignores invisible split toning',()=>{
 const develop=imported('film').recipe.edit.develop!;
 assert.ok(develop.tone!.b[0]<develop.tone!.r[0]);
 assert.notDeepEqual(develop.tone!.r,develop.tone!.g);
 assert.equal(develop.grade,undefined);
 assert.deepEqual(develop.calibration,{shadowTint:0,red:[18,-11],green:[-11,-18],blue:[8,-13]});
});

test('The moody preset maps exposure, calibration and the named strong contrast curve',()=>{
 const {edit}=imported('moody').recipe;
 assert.equal(edit.exposure,0);
 assert.ok(edit.develop!.tone!.master[8]<.4,'exposure darkens the midtones');
 assert.equal(edit.develop?.clarity,58);
 assert.equal(edit.develop?.calibration?.shadowTint,-44);
 assert.deepEqual(edit.develop?.calibration?.red,[37,-26]);
 assert.deepEqual(edit.develop?.hsl?.slice(18,21),[16,0,61]);
 assert.ok(Object.values(edit.hsl).flat().every(value=>value===0));
 assert.ok(edit.develop!.tone!.master[2]<2/16,'darkened shadows');
});

test('The beach preset maps dehaze, sharpening and the shadow and highlight grade',()=>{
 const develop=imported('beach').recipe.edit.develop!;
 assert.equal(develop.warmHsl,true);
 assert.equal(imported('film').recipe.edit.develop?.warmHsl,undefined);
 assert.equal(imported('moody').recipe.edit.develop?.warmHsl,undefined);
 assert.equal(validateDevelop({...develop,warmHsl:'true'})?.warmHsl,undefined);
 assert.equal(develop.dehaze,8);
 assert.deepEqual(develop.sharpen,{amount:20,radius:1,detail:28,masking:0});
 assert.deepEqual(develop.grade?.shadow,[230,25,0]);
 assert.deepEqual(develop.grade?.highlight,[176,18,0]);
 assert.equal(develop.grade?.blending,100);
});

test('imported presets survive storage validation, JSON export and strength scaling',()=>{
 for(const name of presets){
  const {recipe}=imported(name);
  assert.deepEqual(validateDevelop(JSON.parse(JSON.stringify(recipe.edit.develop))),recipe.edit.develop,name);
  assert.deepEqual(decodeRecipe(portableRecipe(recipe)).edit.develop,recipe.edit.develop,name);
 }
 const {edit}=imported('beach').recipe;
 assert.equal(scaleRecipe(edit,40).develop?.amount,40);
});

test('unknown settings and features Granea cannot apply are reported, not fatal',()=>{
 const source=fixture('beach.xmp').replace('crs:Dehaze="+8"','crs:Dehaze="+8" crs:FutureSlider="+12" crs:ZeroSlider="0" crs:CameraProfile="Adobe Vivid"').replace('crs:CameraProfile="Default Color"','');
 const {report}=lightroomRecipe(parseXmpPreset(source),'x');
 assert.deepEqual(report.unsupported.sort(),['FutureSlider','Perfil de color']);
 const kelvin=lightroomRecipe(parseXmpPreset(fixture('retro.xmp').replace('crs:IncrementalTemperature="-10"','crs:Temperature="3200"').replace('crs:IncrementalTint="-23"','')),'x');
 assert.equal(kelvin.recipe.edit.develop?.balance,undefined);
 assert.ok(kelvin.report.unsupported.includes('Balance de blancos'));
 const loud=lightroomRecipe(parseXmpPreset(fixture('retro.xmp').replace('crs:Exposure2012="0.00"','crs:Exposure2012="+6.00"')),'x');
 assert.ok(loud.recipe.edit.develop!.tone!.master[4]>.95);
 assert.deepEqual(loud.report.approximated,['Valores fuera del rango de Granea']);
});

test('active local masks and Look profiles are detected without reading their values',()=>{
 const masked=fixture('retro.lrtemplate').replace('LocalExposure2012 = 0.000000','LocalExposure2012 = 0.500000');
 assert.deepEqual(parseLrtemplate(masked).extras,['masks']);
 assert.deepEqual(parseLrtemplate(fixture('retro.lrtemplate')).extras,[]);
 const look=fixture('film.xmp').replace('<crs:Name>','<crs:Look><rdf:Description crs:Name="Vintage 07" crs:Exposure2012="+3"/></crs:Look><crs:Name>');
 const settings=parseXmpPreset(look);
 assert.deepEqual(settings.extras,['look']);
 assert.equal(settings.values.Exposure2012,0);
 assert.deepEqual(lightroomRecipe(settings,'x').report.unsupported,['Perfil de color']);
});

test('element-form XMP, grayscale and DNG packets are read',()=>{
 const source=`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description xmlns:c="http://ns.adobe.com/camera-raw-settings/1.0/"><c:Exposure2012>+1.00</c:Exposure2012>
  <c:ConvertToGrayscale>True</c:ConvertToGrayscale><c:GrayMixerBlue>-40</c:GrayMixerBlue><c:Name><rdf:Alt><rdf:li xml:lang="x-default">B&amp;W</rdf:li></rdf:Alt></c:Name>
  </rdf:Description></rdf:RDF></x:xmpmeta>`;
 const {recipe}=lightroomRecipe(parseLightroomPreset(source),'fallback');
 assert.equal(recipe.name,'B&W');
 assert.equal(recipe.edit.exposure,0);
 assert.ok(recipe.edit.develop!.tone!.master[8]>.65,'one stop brighter');
 assert.deepEqual(recipe.edit.develop?.mixer,[0,0,0,0,0,-40,0,0]);
 const bytes=new Uint8Array([0x49,0x49,42,0,...new TextEncoder().encode(source),0,0xff]);
 assert.equal(extractXmpPacket(bytes),source);
 assert.equal(extractXmpPacket(new Uint8Array([1,2,3])),undefined);
});

test('files that are not presets are rejected',()=>{
 assert.throws(()=>parseLightroomPreset('hello'));
 assert.throws(()=>parseLightroomPreset('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x/>'));
 assert.throws(()=>parseLightroomPreset('<html><body>nope</body></html>'));
 assert.throws(()=>parseLightroomPreset('s = { value = { settings = { Exposure2012 = '));
 assert.throws(()=>parseLightroomPreset('s = {'+'{'.repeat(40)+'}'.repeat(41)));
 assert.throws(()=>lightroomRecipe(parseLrtemplate('s = { title = "Empty", value = { settings = { Exposure2012 = 0 } } }'),'x'));
});

const flat={exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0};
const regions={shadows:0,darks:0,lights:0,highlights:0,splits:[25,50,75] as [number,number,number]};

test('measured Lightroom tone curves stay ordered and follow the slider the way Lightroom does',()=>{
 assert.equal(basicToneCurve(flat),undefined);
 const up=basicToneCurve({...flat,exposure:1})!,twice=basicToneCurve({...flat,exposure:2})!,most=basicToneCurve({...flat,exposure:5})!;
 assert.ok(up(.5)>.65&&twice(.5)>up(.5)&&most(.25)>twice(.25));
 assert.equal(up(0),0);
 const contrast=basicToneCurve({exposure:0,contrast:100,highlights:-100,shadows:100,whites:-100,blacks:-100})!;
 for(let x=0;x<1;x+=.01)assert.ok(contrast(x+.01)>=contrast(x)-.02&&contrast(x)>=0&&contrast(x)<=1);
 // Whites is far from proportional in Lightroom: +100 moves midtones more than ten times as far as +20.
 const whites=(amount:number)=>basicToneCurve({...flat,whites:amount})!(.5)-.5;
 assert.ok(whites(100)>10*whites(20)&&whites(20)>0);
 assert.ok(Math.abs(whites(40)-(whites(20)+whites(60))/2)<1e-9,'linear between measured amounts');
 assert.ok(Math.abs(basicToneCurve({...flat,contrast:60})!(.25)-(.25-21/255))<1e-9,'a measured amount reads its table');
});

test('parametric regions follow the measured tables and move with the splits',()=>{
 assert.equal(parametricCurve(regions),undefined);
 const darks=parametricCurve({...regions,darks:60})!;
 assert.ok(Math.abs(darks(.375)-(.375+31/255))<1e-9);
 assert.equal(darks(0),0);
 const both=parametricCurve({...regions,darks:60,lights:-60})!,lights=parametricCurve({...regions,lights:-60})!;
 assert.ok(Math.abs(both(.5)-.5-(darks(.5)-.5)-(lights(.5)-.5))<1e-9,'regions add up');
 const shadows=parametricCurve({...regions,shadows:-60})!,narrow=parametricCurve({...regions,shadows:-60,splits:[10,50,75]})!;
 assert.ok(narrow(.2)>shadows(.2)+.02,'a lower split confines the shadows region');
 assert.ok(Math.abs(narrow(.6)-shadows(.6))<.02);
 const master=composeToneCurves([parametricCurve({shadows:-100,darks:100,lights:-100,highlights:100,splits:[25,50,75]})],{})!.master;
 master.forEach((value,index)=>assert.ok(index===0||value>=master[index-1]));
});

test('white balance gains brighten, never darken, and add temperature to tint',()=>{
 assert.equal(whiteBalanceGains(0,0),undefined);
 const warm=whiteBalanceGains(50,0)!,mild=whiteBalanceGains(25,0)!,cool=whiteBalanceGains(-50,0)!;
 assert.ok(warm[0]>warm[1]&&warm[1]>warm[2]&&cool[2]>cool[1]&&cool[1]>cool[0]);
 assert.ok(mild[0]>1&&mild[0]<warm[0]);
 assert.deepEqual(warm,[2.8662,2.3443,1]);
 for(const [temperature,tint] of [[-100,-100],[-50,0],[100,100],[12,17],[-7,-20],[0,-100]])
  assert.ok(Math.min(...whiteBalanceGains(temperature,tint)!)>=1);
 const green=whiteBalanceGains(0,-20)!,mixed=whiteBalanceGains(20,-20)!,amber=whiteBalanceGains(20,0)!;
 const least=Math.min(...amber.map((gain,channel)=>gain*green[channel]));
 mixed.forEach((gain,channel)=>assert.ok(Math.abs(gain-amber[channel]*green[channel]/least)<.001));
});

test('the monotone curve passes through its points without overshoot',()=>{
 const curve=monotoneCurve([[0,0],[.25,.1],[.5,.5],[.75,.9],[1,1]]);
 assert.equal(curve(.25),.1);
 assert.equal(curve(.5),.5);
 for(let x=0;x<=1;x+=.01)assert.ok(curve(x)>=0&&curve(x)<=1&&curve(x+.01)>=curve(x)-1e-9);
});

test('black and white presets ignore leftover colour settings and use the gray mixer',()=>{
 const source=fixture('beach.xmp').replace('crs:ConvertToGrayscale="False"','crs:ConvertToGrayscale="True" crs:GrayMixerBlue="-30"');
 const {edit}=lightroomRecipe(parseXmpPreset(source),'x').recipe;
 assert.equal(edit.develop?.presence,undefined);
 assert.ok(Object.values(edit.hsl).flat().every(value=>value===0));
 assert.equal(edit.develop?.hsl,undefined);
 assert.equal(edit.develop?.mixer?.[5],-30);
 const monochrome=lightroomRecipe(parseXmpPreset(fixture('retro.xmp').replace('crs:CameraProfile="Default Color"','crs:CameraProfile="Adobe Monochrome"')),'x');
 assert.ok(monochrome.recipe.edit.develop?.mixer);
});

test('raw defaults and legacy keys next to 2012 keys do not trigger work or warnings',()=>{
 const source=fixture('film.xmp').replace('crs:ColorNoiseReduction="0"','crs:ColorNoiseReduction="25" crs:Exposure="+0.50" crs:Brightness="+50" crs:Contrast="+25" crs:Shadows="5" crs:Clarity="0" crs:CurveRefineSaturation="100"');
 const {recipe,report}=lightroomRecipe(parseXmpPreset(source),'x');
 assert.equal(recipe.edit.develop?.noise.color,0);
 assert.equal(recipe.edit.exposure,0);
 assert.deepEqual(report,{approximated:[],unsupported:[]});
 const lens=lightroomRecipe(parseXmpPreset(fixture('film.xmp').replace('crs:VignetteAmount="0"','crs:VignetteAmount="-40"')),'x');
 assert.equal(lens.recipe.edit.develop?.vignette?.amount,-40);
});

test('presets with thousands of brush dabs import, and their masks are reported',()=>{
 const dabs=Array.from({length:8000},(_,index)=>`<rdf:li>d ${index/8000} 0.5</rdf:li>`).join('');
 const nested='<rdf:Seq><rdf:li><rdf:Description>'.repeat(20)+`<crs:Dabs><rdf:Seq>${dabs}</rdf:Seq></crs:Dabs><crs:LocalExposure2012>0.4</crs:LocalExposure2012>`+'</rdf:Description></rdf:li></rdf:Seq>'.repeat(20);
 const source=fixture('film.xmp').replace('<crs:Name>',`<crs:PaintBasedCorrections>${nested}</crs:PaintBasedCorrections><crs:Name>`);
 const settings=parseXmpPreset(source);
 assert.deepEqual(settings.extras,['masks']);
 assert.equal(settings.values.Exposure2012,0);
 const lua=fixture('film.lrtemplate').replace('settings = {',`settings = {\n PaintBasedCorrections = { { Dabs = { ${Array.from({length:8000},()=>'"d 0.1 0.2"').join(',')} }, LocalExposure2012 = 0 } },`);
 assert.deepEqual(parseLrtemplate(lua).extras,[]);
});

test('malformed markup fails fast instead of rescanning the file',()=>{
 for(const opening of ['<!--','<![CDATA[','<?','</a','<a b="']){
  const started=performance.now();
  assert.throws(()=>parseXmpPreset(opening.repeat(200000)));
  assert.ok(performance.now()-started<1500,opening);
 }
});

test('Lua long strings, block comments and byte escapes are read',()=>{
 const settings=parseLrtemplate('--[[ header ]]\ns = { title = "Caf\\195\\169", value = { settings = { Exposure2012 = 1, Notes = [[a ] b]], --[==[ x ]==]\n Vibrance = 10 } } }');
 assert.equal(settings.name,'Café');
 assert.equal(settings.values.Vibrance,10);
 assert.equal(settings.values.Notes,'a ] b');
});

test('DNG files are searched for the packet that carries develop settings',()=>{
 const preview='<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>';
 const preset=fixture('retro.xmp').trim();
 const bytes=new TextEncoder().encode('II*\0'+preview+'\0'+preset);
 assert.equal(extractXmpPacket(bytes),preset);
});
