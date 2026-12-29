import {expect,test} from 'bun:test';
import {cameraEdit,cameras,captureFormats,captureOptions,decodeCameraPreferences,isCaptureFormat,makeNegative,filmGrain} from '../src/camera/analog-camera';
import {nextFormat,orientedFormat,cropChoices,formatLabel,formatRatio,formatSteps,isScreenFormat,screenFormat} from '../src/camera/capture-format';
import {jump,lightLabels,menu,nextTimer,noLight,openRuler,rulers,varyLight,visibleLight,withLightAmount,withLightKind} from '../src/camera/look-controls';
import {createLookDraft,type LookPatch} from '../src/camera/look-draft';
import {rulerOffset,rulerStep,rulerTicks,rulerValue} from '../src/camera/ruler-scale';
import {formatStride,hold,touch,type Gesture} from '../src/camera/viewfinder-gesture';
import {lightKinds} from '../src/camera/viewfinder-look';
import {decodeEdit} from '../src/editor/edit-codec';
import {cropSize,freshEdit,type Photo} from '../src/editor/model';
import {photoExportPlan} from '../src/export/export-plan';
import {translators} from '../src/i18n/copy';
import {blank,decodeLibrary,encodeLibrary,libraryVersion} from '../src/library/library-codec';

const pressed:Gesture={kind:'pressed',at:{x:100,y:300}};
const at=(y:number,x=100)=>[{x,y}];
const index=(gesture:Gesture)=>gesture.kind==='formats'?gesture.index:undefined;
const photo=(width=3024,height=4032):Photo=>({id:'shot',uri:'/docs/granea-photos/shot.jpg',preview:'/docs/granea-photos/shot-preview.jpg',name:'Shot',width,height,created:0,favorite:false,edit:freshEdit(),history:[]});

test('a tap, a drag and two fingers never become a change of format',()=>{
 expect(touch(pressed,at(306),1)).toEqual(pressed);
 const dragged=touch(pressed,at(315),1);
 expect(dragged).toEqual({kind:'moved'});
 expect(hold(dragged,2,9)).toEqual(dragged);
 const pinch=touch(pressed,[...at(300),{x:130,y:340}],2);
 expect(pinch).toEqual({kind:'pinch',distance:50,zoom:2});
 expect(hold(pinch,2,9)).toEqual(pinch);
 // The pinch keeps its starting distance, and the finger left behind does nothing.
 expect(touch(pinch,[...at(300),{x:160,y:380}],3)).toBe(pinch);
 expect(touch(pinch,at(300),3)).toEqual({kind:'moved'});
 expect(touch({kind:'idle'},at(300),1)).toEqual({kind:'idle'});
});

test('a hold changes nothing until the finger slides, and a second finger cancels it',()=>{
 const held=hold(pressed,3,9);
 expect(index(held)).toBe(3);
 expect(touch(held,at(300),1)).toBe(held);
 expect(index(touch(held,at(310),1))).toBe(3);
 expect(touch(held,[...at(200),{x:130,y:240}],1).kind).toBe('pinch');
 expect(hold(pressed,-1,9)).toBe(pressed);
 expect(hold(pressed,0,1)).toBe(pressed);
});

test('sliding steps one format per stride, resists a shaking hand and turns back at once from the ends',()=>{
 let held=hold(pressed,3,9);
 held=touch(held,at(300-formatStride),1);
 expect(index(held)).toBe(2);
 held=touch(held,at(300-formatStride*.45),1);
 expect(index(held)).toBe(2);
 held=touch(held,at(300-formatStride*.35),1);
 expect(index(held)).toBe(3);
 held=touch(held,at(300-formatStride*20),1);
 expect(index(held)).toBe(0);
 held=touch(held,at(300-formatStride*19),1);
 expect(index(held)).toBe(1);
 held=touch(held,at(300+formatStride*40),1);
 expect(index(held)).toBe(8);
});

test('the gesture goes from the tallest format to the widest and visits every one',()=>{
 const screen=screenFormat({width:393,height:852})!;
 const steps=formatSteps([...captureFormats,screen]);
 expect(steps).toEqual(['24:65',screen,'9:16','2:3','3:4','4:5','1:1','5:4','4:3','3:2','16:9','65:24']);
 for(const {crop} of cameras)expect(steps).toContain(crop);
});

test('the full screen format is an ordinary ratio that never collides with the others',()=>{
 const same=screenFormat({width:360,height:640})!;
 expect(same).toBe('9:16.000');
 expect(formatLabel(same)).toBe('Pantalla completa');
 expect(formatLabel('9:16')).toBe('9:16 · Historia');
 expect(screenFormat({width:0,height:800})).toBeUndefined();
 expect(screenFormat({width:NaN,height:800})).toBeUndefined();
 for(const size of [{width:320,height:480},{width:393,height:852},{width:1366,height:900},{width:100,height:9000}]){
  const format=screenFormat(size);
  expect(isCaptureFormat(format)).toBe(true);
 }
 for(const value of ['9:19','9:0.000','9:99.000','9:19.5','full','9:16.000:1',9,null])expect(isScreenFormat(value)).toBe(false);
});

test('a photo keeps the framing of the viewfinder through editing, storage and export',()=>{
 const area={width:393,height:852};
 for(const crop of ['2:3',screenFormat(area)!] as const){
  const shot=makeNegative(photo(),{profile:'field',exposure:0,temperature:0,crop});
  expect(shot.edit.crop).toBe(crop);
  const {w,h}=cropSize(shot.width,shot.height,shot.edit);
  expect(w/h).toBeCloseTo(formatRatio(crop),6);
  expect(Math.min(shot.width-w,shot.height-h)).toBeCloseTo(0,6);
  expect(decodeEdit(JSON.parse(JSON.stringify(shot.edit)))?.crop).toBe(crop);
  const [restored]=decodeLibrary(encodeLibrary({...blank,photos:[shot]}),'/docs/').library.photos;
  expect(restored?.edit.crop).toBe(crop);
  expect(restored?.cameraLook?.crop).toBe(crop);
  const output=photoExportPlan(shot.width,shot.height,shot.edit,'Original');
  expect(Math.abs(output.width/output.height-formatRatio(crop))).toBeLessThan(.002);
 }
 expect(Math.abs(formatRatio(screenFormat(area)!)*area.height-area.width)).toBeLessThan(.05);
});

test('the editor offers 2:3, and full screen only where the photo has it',()=>{
 expect(cropChoices('2:3',undefined).items).toContain('2:3');
 expect(cropChoices('Libre','3:2').items).not.toContain('Pantalla completa');
 const screen='9:19.512';
 expect(cropChoices(screen,screen).value).toBe('Pantalla completa');
 const changed=cropChoices('1:1',screen);
 expect(changed.value).toBe('1:1');
 expect(changed.crop('Pantalla completa')).toBe(screen);
 expect(changed.crop('Libre')).toBe('Libre');
});

test('camera preferences bound the grain and the light and drop what they do not know',()=>{
 const light={kind:'prism',amount:40,variant:3};
 const saved=decodeCameraPreferences({profile:'field',format:'9:19.512',minimal:true,dials:true,grain:30,light});
 expect(saved).toMatchObject({format:'9:19.512',grain:30,light});
 expect(decodeCameraPreferences(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
 expect(decodeCameraPreferences({grain:900,light:{kind:'prism',amount:-4,variant:2.7,x:3,y:.5}}))
  .toMatchObject({grain:100,light:{kind:'prism',amount:0,variant:2}});
 expect(decodeCameraPreferences({light:{kind:'prism',amount:4,variant:0,x:3,y:.5}}).light).toEqual({kind:'prism',amount:4,variant:0});
 const old=decodeCameraPreferences({profile:'field'});
 expect('grain' in old||'light' in old).toBe(false);
 expect('minimal' in saved||'dials' in saved).toBe(false);
 const bad=decodeCameraPreferences({format:'9:999',minimal:'yes',grain:'40',light:{kind:'laser',amount:10,variant:0}});
 expect([bad.format,bad.grain,bad.light]).toEqual([undefined,undefined,undefined]);
});

test('a photo carries its grain and light, and a light at zero stays in the preferences',()=>{
 const on=captureOptions(decodeCameraPreferences({grain:0,light:{kind:'edge-leak',amount:20,variant:1}}),7);
 expect(on).toMatchObject({grain:0,light:{kind:'edge-leak',amount:20,variant:1}});
 const off=captureOptions(decodeCameraPreferences({light:{kind:'edge-leak',amount:0,variant:1}}),7);
 expect('light' in off||'grain' in off).toBe(false);
 const shot=makeNegative(photo(),on);
 const [restored]=decodeLibrary(encodeLibrary({...blank,photos:[shot]}),'/docs/').library.photos;
 expect(restored?.cameraLook).toMatchObject({grain:0,light:{kind:'edge-leak',amount:20,variant:1}});
});

test('libraries written before the viewfinder adjustments load with the same look',()=>{
 const shot=makeNegative(photo(),{profile:'toy',exposure:4,temperature:2,seed:9,crop:'9:16'});
 const current=JSON.parse(encodeLibrary({...blank,photos:[shot]})) as Record<string,unknown>;
 expect(current.version).toBe(libraryVersion);
 const {library,dropped}=decodeLibrary(JSON.stringify({...current,version:14}),'/docs/');
 expect(dropped).toBe(0);
 const look=library.photos[0]!.cameraLook!;
 expect(look).toEqual({profile:'toy',exposure:4,temperature:2,seed:9,crop:'9:16'});
 expect(cameraEdit(look)).toEqual(shot.edit);
});

test('only one control is open, and values set without the ruler move it',()=>{
 const grain=openRuler('grain');
 expect(grain).toEqual({kind:'ruler',control:'grain',jumps:0});
 expect(jump(grain)).toEqual({kind:'ruler',control:'grain',jumps:1});
 expect(jump(menu)).toBe(menu);
 expect([nextTimer(0),nextTimer(3),nextTimer(10),nextTimer(7)]).toEqual([3,10,0,0]);
});

test('choosing a light turns it on, turning it off remembers it and varying it moves on',()=>{
 const chosen=withLightKind(undefined,'prism');
 expect(chosen).toEqual({kind:'prism',amount:50,variant:0});
 const off=withLightKind(withLightAmount(chosen,30),undefined);
 expect(off).toEqual({kind:'prism',amount:0,variant:0});
 expect(visibleLight(off)).toBeUndefined();
 expect(varyLight(off)).toEqual({kind:'prism',amount:50,variant:1});
 expect(varyLight({...chosen,variant:9999}).variant).toBe(0);
});

test('the ruler reads back every value it can show and stops at its ends',()=>{
 for(const scale of Object.values(rulers)){
  const ticks=rulerTicks(scale);
  expect([ticks[0]!.value,ticks.at(-1)!.value]).toEqual([scale.min,scale.max]);
  for(const {value,x} of ticks){expect(rulerOffset(value,scale)).toBe(x);expect(rulerValue(x,scale)).toBe(value);}
  expect(rulerValue(-500,scale)).toBe(scale.min);
  expect(rulerValue(1e6,scale)).toBe(scale.max);
  expect(rulerStep(scale.max,1,scale)).toBe(scale.max);
  expect(rulerStep(scale.min,1,scale)).toBe(scale.min+10);
 }
});

test('a moving ruler rebuilds the filter at a steady pace and stores one value when it settles',async()=>{
 const shown:(LookPatch|undefined)[]=[],stored:LookPatch[]=[];
 const draft=createLookDraft({show:patch=>shown.push(patch),commit:patch=>stored.push(patch)},20,60);
 for(let exposure=1;exposure<=30;exposure++)draft.adjust({exposure});
 expect(shown).toEqual([{exposure:1}]);
 await Bun.sleep(35);
 expect(shown).toEqual([{exposure:1},{exposure:30}]);
 expect(stored).toEqual([]);
 await Bun.sleep(80);
 expect(stored).toEqual([{exposure:30}]);
 expect(shown.at(-1)).toBeUndefined();

 // The shutter does not wait for the value to settle, and nothing arrives afterwards.
 draft.adjust({grain:10});
 draft.adjust({exposure:4});
 draft.flush();
 expect(stored.at(-1)).toEqual({grain:10,exposure:4});
 const count=[shown.length,stored.length];
 draft.flush();
 await Bun.sleep(90);
 expect([shown.length,stored.length]).toEqual(count);
});

test('formats, lights and ruler names are translated',()=>{
 const keys=[noLight,'Pantalla completa',...lightKinds.map(kind=>lightLabels[kind]),...Object.values(rulers).map(ruler=>ruler.label)];
 expect(keys.filter(key=>translators.en(key)===key)).toEqual([]);
});

test('the grain ruler starts where the film of the camera is',()=>{
 const look={seed:50,exposure:0,temperature:0};
 expect(filmGrain({...look,profile:'silver'})).toBe(34);
 expect(filmGrain({...look,profile:'silver',grain:3})).toBe(34);
 expect(filmGrain({...look,profile:'ccd'})).toBe(0);
});

test('quick format cycles in place and the saved choice is independent of the capture orientation',()=>{
 let format=nextFormat(undefined);
 for(const [portrait,landscape] of [['9:16','16:9'],['3:4','4:3'],['4:5','5:4'],['1:1','1:1']] as const){
  expect(format).toBe(portrait);
  const prefs=decodeCameraPreferences(JSON.parse(JSON.stringify({format})));
  expect(prefs.format).toBe(portrait);
  expect(orientedFormat(format,false)).toBe(portrait);
  const shot=orientedFormat(format,true);
  expect(shot).toBe(landscape);
  expect(isCaptureFormat(shot)).toBe(true);
  expect(cameraEdit({...captureOptions({...prefs,format:shot},50),seed:50}).crop).toBe(landscape);
  expect(formatRatio(shot)*formatRatio(format)).toBeCloseTo(1);
  format=nextFormat(prefs.format);
 }
 expect(format).toBe('9:16');
});
