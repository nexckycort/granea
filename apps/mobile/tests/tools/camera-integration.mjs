import {checkDials} from './camera-dials.mjs';
// Isolate native mocks from other Bun suites. Render the real camera component
// with a small hook host and inspect the props sent to both native views.
import {jest,mock} from 'bun:test';
import assert from 'node:assert/strict';
const state=[];
let cursor=0;
let focused=true;
// Only the shots and the return to the camera need a mounted screen, and one run of its effects is enough.
let mounting=false;
/** The queue tests keep the camera mounted, so their effects run again only when something changes. */
let effects=false;
let settingsOpened=0;
const platform={OS:'android'};
const appListeners=new Set();
const hooks={
 useState(initial){
  const i=cursor++;
  if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
  return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;}];
 },
useEffect(run,deps=[]){
  if(mounting){run();return;}
  if(!effects)return;
  const i=cursor++,before=state[i];
  if(before&&deps.every((dep,index)=>Object.is(dep,before[index])))return;
  state[i]=deps;run();
 },useCallback:fn=>fn,useRef:current=>hooks.useState(()=>({current}))[0],useMemo:fn=>fn(),
 createElement:(type,props,...children)=>({type,props:{...props,children}}),
};
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react',()=>({...hooks,default:hooks}));
mock.module('react-native-svg',()=>({default:'svg',Path:'path'}));
mock.module('react-native',()=>({
AppState:{currentState:'active',addEventListener:(_,listener)=>{appListeners.add(listener);return {remove:()=>appListeners.delete(listener)};}},Platform:platform,StyleSheet:{create:x=>x},
 useWindowDimensions:()=>({width:400,height:800}),ScrollView:'scroll',View:'view',Image:'image',Alert:{},
}));
let permission={hasPermission:true};
let photoOptions;
const device={minZoom:1,maxZoom:5,minExposureBias:-2,maxExposureBias:2,supportsExposureBias:true,supportsFPS:()=>false,supportsSpeedQualityPrioritization:false};
let shots=0;
// How each photo was lit: the mode sent to the camera and the brightness of the screen.
const flashes=[];
let brightness='system';
mock.module('expo-brightness',()=>({
 getBrightnessAsync:async()=>.4,
 setBrightnessAsync:async value=>{brightness=value;},
 restoreSystemBrightnessAsync:async()=>{brightness='system';},
}));
let shoot=async({flashMode})=>{shots++;flashes.push([flashMode,brightness]);return {filePath:'/shot.jpg',width:4,height:3,orientation:'up'};};
const photoOutput={capturePhotoToFile:options=>shoot(options)};
mock.module('react-native-vision-camera',()=>({
 Camera:'native',useCameraDevice:()=>device,useCameraPermission:()=>permission,usePhotoOutput:options=>{photoOptions=options;return photoOutput;},
}));
mock.module('react-native-worklets',()=>({scheduleOnRN:run=>run()}));
mock.module('react-native-vision-camera-skia',()=>({SkiaCamera:'skia'}));
mock.module('expo-router',()=>({useIsFocused:()=>focused}));
mock.module('expo-file-system',()=>({File:class{}}));
mock.module('lucide-react-native',()=>({Camera:'camera',CameraOff:'camera-off',SwitchCamera:'switch',Zap:'flash',ZapOff:'off',ChevronLeft:'back',Dices:'dice',Grip:'grip',Lightbulb:'bulb',RotateCcw:'reset',SunMedium:'sun',Timer:'timer'}));
mock.module('../../src/camera/gear',()=>({Guides:'guides'}));
mock.module('../../src/camera/viewfinder-touch',()=>({ViewfinderTouch:'touch',ShutterBlink:'blink'}));
mock.module('../../src/camera/ruler',()=>({Ruler:'ruler'}));
mock.module('../../src/lib/use-latest',()=>({useLatest:value=>hooks.useMemo(()=>{const ref=hooks.useRef(value);ref.current=value;return ref;})}));
mock.module('../../src/lib/report-error',()=>({reportError(){}}));
mock.module('../../src/camera/finder-guide',()=>({FinderGuide:'finder'}));
mock.module('../../src/signature/signature-ui',()=>({SignatureGuide:'signature'}));
mock.module('../../src/camera/live-camera-renderer',()=>({createLiveFrameRenderer:()=>()=>{}}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Chips:'chips',Control:'control',Group:'group',ToggleRow:'toggle',IconButton:'icon',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/components/ui/haptics',()=>({haptic(){}}));
mock.module('../../src/components/ui/dialog',()=>({showDialog:()=>{}}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/lib/permissions',()=>({openSettings:()=>{settingsOpened++;}}));
mock.module('../../src/camera/camera-permission',()=>({CameraPermission:'permission'}));
mock.module('../../src/components/ui/empty-state',()=>({EmptyState:'empty'}));
let volume;
mock.module('../../src/camera/use-volume-shutter',()=>({useVolumeShutter:(active,press)=>{volume={active,press};}}));
const {LivePhotoCamera}=await import('../../src/camera/live-photo-camera.tsx');
function render(extra={}){
 cursor=0;
 const views={labels:{},texts:[]};
 function visit(item){
  if(Array.isArray(item))return item.forEach(visit);
  if(typeof item==='string')views.texts.push(item);
  if(!item?.props)return;
  if(typeof item.type==='function')return visit(item.type(item.props));
  const label=item.props.label??item.props.accessibilityLabel;
  if(label)views.labels[label]=item.props;
  if(item.props.onLayout)views.slot=item.props;
  if(item.props.style?.aspectRatio)views.frame=item.props.style;
  views[item.type]=item.props;
  visit(item.props.children);
 }
 visit(LivePhotoCamera({gear:{},look:{profile:'field',seed:1,temperature:0,exposure:0},timer:0,...extra}));
 return views;
}
function idle(view){
 assert.equal(view.zoom,undefined);
 assert.equal(view.exposure,undefined);
}
idle(render().skia);
render().skia.onStarted();
idle(render().skia);
render().chips.onChange('2×');
render().control.onChange(1);
assert.equal(render().skia.zoom,2);
assert.equal(render().skia.exposure,1);
focused=false;
idle(render().skia);
focused=true;
render().skia.onStopped();
idle(render().skia);
render().button.onPress();
idle(render().native);
render().native.onStarted();
assert.equal(render().native.exposure,1);
render().native.onError(new Error('Camera is not active'));
render().button.onPress();
idle(render().native);


const portrait={deck:'profiles',look:{profile:'field',crop:'9:16'},renderSettings:controls=>jsx('settings',{children:controls})};
for(const [width,height] of [[360,310],[320,560],[430,400]]){
 render(portrait).slot.onLayout({nativeEvent:{layout:{width,height}}});
 const {frame,settings,scroll}=render(portrait);
 assert.equal(frame.width,Math.min(width,height*9/16));
 assert.equal(frame.aspectRatio,9/16);
 assert.ok(settings.children);
 assert.equal(scroll.children,'profiles');
 // The catalogue sheet opens from the deck. Its first tap must reach the button, not only hide the keyboard.
 assert.equal(scroll.keyboardShouldPersistTaps,'handled');
}

// A session that fails while an ISO request is pending must not lock the shutter after a retry.
platform.OS='ios';
state.length=0;
device.supportsExposureLocking=true;
const shutter=()=>render().labels['Capturar foto'];
let answer;
const controller={maxISO:800,minISO:50,maxExposureDuration:1,minExposureDuration:.001,exposureDuration:.01,
 setExposureLocked:()=>new Promise(resolve=>{answer=resolve;})};
function startSession(){
 const {skia}=render({gear:undefined});
 skia.ref.current={controller};
 skia.onStarted();
}
startSession();
render({gear:undefined}).chips.onChange('ISO 400');
assert.equal(shutter().disabled,true);
render({gear:undefined}).skia.onError(new Error('interrupted'));
render().button.onPress();
startSession();
assert.equal(shutter().disabled,false);
answer();
await new Promise(resolve=>setTimeout(resolve));
assert.equal(render({gear:undefined}).chips.value,'ISO Auto');

// iOS swaps the camera of a running session and never reports a new start. The shutter must come back.
state.length=0;
device.position='back';
const switchCamera=()=>render().labels['Cambiar cámara'].onPress();
render().skia.onConfigured();
assert.equal(shutter().disabled,true);
startSession();
switchCamera();
assert.equal(shutter().disabled,true);
render().skia.onConfigured();
assert.equal(shutter().disabled,false);
// A stopped session, or Android, still waits for the start event.
render().skia.onStopped();
render().skia.onConfigured();
assert.equal(shutter().disabled,true);
platform.OS='android';
startSession();
switchCamera();
render().skia.onConfigured();
assert.equal(shutter().disabled,true);
platform.OS='ios';

// Without permission the notice explains the camera, asks once, and then leads to the settings.
state.length=0;
let requests=0;
permission={hasPermission:false,canRequestPermission:true,requestPermission:async()=>{requests++;return false;}};
let view=render(portrait);
assert.equal(view.empty.title,'Tu cámara de película');
assert.equal(view.scroll.children,'profiles');
assert.equal(view.press.disabled,true);
await view.permission.request();
assert.equal(requests,1);
permission={...permission,canRequestPermission:false};
view=render(portrait);
assert.equal(view.empty.title,'La cámara está desactivada');
view.button.onPress();
assert.equal(settingsOpened,1);
assert.equal(requests,1);

// The row of adjustments: the timer cycles, a ruler takes the place of the row, and minimal mode hides them with the tools.
state.length=0;
permission={hasPermission:true};
platform.OS='android';
device.hasFlash=true;
const patches=[];
const adjustable={deck:'profiles',onAdjust:patch=>patches.push(patch)};
render(adjustable).slot.onLayout({nativeEvent:{layout:{width:300,height:500}}});
render(adjustable).labels.Temporizador.onPress();
assert.deepEqual(patches.pop(),{timer:3});
render(adjustable).labels.Grano.onPress();
view=render(adjustable);
// Without a grain of its own the ruler starts at the grain of the film and changes nothing.
assert.ok(view.ruler.value>0);
assert.ok(view.texts.some(text=>text.includes('De la película')));
assert.equal(view.labels.Grano,view.ruler);
assert.equal(view.labels.Temporizador,undefined);
assert.equal(patches.length,0);
view.ruler.onChange(60);
view=render(adjustable);
assert.equal(view.ruler.value,60);
assert.ok(view.texts.some(text=>text.includes('60')));
assert.equal(patches.length,0);
// The shutter stores the value first, so the photo has the look that was on screen.
render(adjustable).skia.onStarted();
render(adjustable).labels['Capturar foto'].onPress();
assert.deepEqual(patches.pop(),{grain:60});
await new Promise(resolve=>setTimeout(resolve));
render(adjustable).labels['Volver a los ajustes'].onPress();
render(adjustable).labels.Luz.onPress();
assert.ok(render(adjustable).texts.some(text=>text.includes('Sin luz')));
assert.deepEqual([render(adjustable).chips].flat()[0].items.slice(0,2),['Sin luz','Velo cálido']);
render(adjustable).chips.onChange('Prisma');
assert.deepEqual(patches.pop(),{light:{kind:'prism',amount:50,variant:0}});
render(adjustable).labels['Variar la luz'].onPress();
assert.equal(patches.pop().light.variant,1);
render(adjustable).labels['Activar flash'].onPress();
view=render({...adjustable,minimal:true});
assert.equal(view.ruler,undefined);
assert.equal(view.chips,undefined);
assert.equal(view.labels['Cambiar cámara'],undefined);
assert.ok(view.labels['Desactivar flash']);
assert.ok(view.labels['Capturar foto']);
view.labels['Desactivar flash'].onPress();
assert.equal(render({...adjustable,minimal:true}).labels['Activar flash'],undefined);

// Full screen puts the photo behind the controls at the exact proportions that are stored.
const fullLook={profile:'field',seed:1,temperature:0,exposure:0,crop:'9:19.512'};
render({...adjustable,look:fullLook}).slot.onLayout({nativeEvent:{layout:{width:393,height:852}}});
view=render({...adjustable,look:fullLook});
assert.equal(view.slot.style.position,'absolute');
assert.ok(Math.abs(view.frame.width-393)<.05);

// The volume buttons take one photo, wait for the session like the shutter, and are free outside the camera.
state.length=0;
shots=0;
let delivered=0;
const shooting={onCapture:async()=>{delivered++;}};
mounting=true;
render(shooting);
mounting=false;
assert.equal(volume.active,true);
volume.press();
assert.equal(shots,0);
render(shooting).skia.onStarted();
render(shooting);
volume.press();
volume.press();
render(shooting);
assert.equal(volume.active,true);
volume.press();
await new Promise(resolve=>setTimeout(resolve));
assert.deepEqual([shots,delivered],[1,1]);
focused=false;
render(shooting);
assert.equal(volume.active,false);
focused=true;
permission={hasPermission:false};
render(shooting);
assert.equal(volume.active,false);

// Reopening the app over its own camera pauses it so briefly that CameraX stays open and reports no new start.
state.length=0;
permission={hasPermission:true};
appListeners.clear();
mounting=true;
render(shooting);
mounting=false;
render(shooting).skia.onStarted();
assert.equal(render(shooting).labels['Capturar foto'].disabled,false);
for(const listener of appListeners)listener('background');
assert.equal(render(shooting).labels['Capturar foto'].disabled,true);
for(const listener of appListeners)listener('active');
assert.equal(render(shooting).labels['Capturar foto'].disabled,false);
render(shooting).skia.onStopped();
assert.equal(render(shooting).labels['Capturar foto'].disabled,true);

// Android opens the camera at 1x after every photo. The chosen zoom must reach it before it starts again.
state.length=0;
permission={hasPermission:true};
device.minZoom=.5;
const zooms=[];
render().skia.ref.current={controller:{minZoom:.5,maxZoom:5,setZoom:value=>{zooms.push(value);return Promise.reject(new Error('Camera is not active.'));}}};
render().skia.onStarted();
[render().chips].flat()[0].onChange('0.5×');
assert.equal(render().skia.zoom,.5);
function mount(){
 mounting=true;
 const views=render();
 mounting=false;
 return views;
}
focused=false;
mount().skia.onStopped();
assert.deepEqual(zooms,[]);
focused=true;
assert.equal(mount().skia.zoom,undefined);
assert.deepEqual(zooms,[.5]);
await new Promise(resolve=>setTimeout(resolve));
render().skia.onStarted();
view=render();
assert.equal(view.skia.zoom,.5);
assert.equal([view.chips].flat()[0].value,'0.5×');

// A front camera without a flash is lit by the screen, which gets its brightness back even if the app is left halfway.
state.length=0;
flashes.length=0;
device.hasFlash=false;
device.position='back';
assert.equal(render(shooting).labels['Activar flash'],undefined);
jest.useFakeTimers();
async function shootSelfie(leave){
 mount();
 render(shooting).skia.onStarted();
 render(shooting).labels['Capturar foto'].onPress();
 await jest.advanceTimersByTimeAsync(50);
 if(leave)for(const listener of appListeners)listener('background');
 const during=brightness;
 await jest.advanceTimersByTimeAsync(900);
 return during;
}
device.position='front';
assert.equal(await shootSelfie(),'system');
assert.deepEqual(flashes,[['off','system']]);
render(shooting).labels['Activar flash'].onPress();
assert.equal(await shootSelfie(),1);
assert.deepEqual(flashes.splice(0),[['off','system'],['off',1]]);
assert.equal(brightness,'system');
assert.equal(await shootSelfie(true),'system');
assert.deepEqual(flashes,[]);
platform.OS='ios';
assert.equal(await shootSelfie(),1);
assert.equal(brightness,.4);
// The iPhone lights its own screen for the front camera and says it has a flash.
flashes.length=0;
device.hasFlash=true;
assert.equal(await shootSelfie(),.4);
assert.deepEqual(flashes,[['on',.4]]);
jest.useRealTimers();

// Back to an Android camera with a flash.
platform.OS='android';
Object.assign(device,{hasFlash:true,position:'back',minZoom:1});
// The quick shutter is offered where the camera has it, and gives way to the flash and to a camera that fails with it.
state.length=0;
const changes=[];
const quick=on=>({...adjustable,quick:{on,change:value=>changes.push(value)}});
const layout=()=>render(quick(false)).slot.onLayout({nativeEvent:{layout:{width:300,height:500}}});
layout();
assert.equal(render(quick(false)).toggle,undefined);
device.supportsSpeedQualityPrioritization=true;
render(quick(false)).toggle.onChange(true);
assert.deepEqual(changes,[true]);
assert.equal(photoOptions.qualityPrioritization,'balanced');
render(quick(true));
view=render(quick(true));
assert.equal(photoOptions.qualityPrioritization,'speed');
assert.deepEqual(view.skia.constraints,[{fps:30}]);
render(quick(true)).skia.onStarted();
view=render(quick(true));
assert.equal(view.labels['Capturar foto'].disabled,false);
view.labels['Activar flash'].onPress();
render(quick(true));
view=render(quick(true));
assert.equal(photoOptions.qualityPrioritization,'balanced');
// The session starts again for the new mode, and the shutter waits for it.
assert.equal(view.labels['Capturar foto'].disabled,true);
view.labels['Desactivar flash'].onPress();
render(quick(true));
render(quick(true)).skia.onError(new Error('not supported'));
render(quick(true));
view=render(quick(true));
assert.equal(photoOptions.qualityPrioritization,'balanced');
assert.equal(view.empty,undefined);
view.skia.onError(new Error('camera in use'));
assert.ok(render(quick(true)).empty);

// 60 frames per second, until most of them take too long. Then the camera stays at 30, also the next time it opens.
state.length=0;
device.supportsFPS=()=>true;
layout();
view=render(quick(false));
assert.deepEqual(view.skia.constraints.map(item=>item.fps),[undefined,60]);
let clock=0;
const realNow=performance.now.bind(performance);
performance.now=()=>clock+=10;
for(let frame=0;frame<100;frame++)view.skia.onFrame({},()=>{});
render(quick(false));
assert.equal(render(quick(false)).skia.constraints[0].fps,undefined);
performance.now=()=>clock+=20;
for(let frame=0;frame<100;frame++)view.skia.onFrame({},()=>{});
performance.now=realNow;
render(quick(false));
assert.deepEqual(render(quick(false)).skia.constraints,[{fps:30}]);
state.length=0;
layout();
assert.deepEqual(render(quick(false)).skia.constraints,[{fps:30}]);
device.supportsFPS=()=>false;
device.supportsSpeedQualityPrioritization=false;

// The shutter is free as soon as the press is stored. Frames that were taken are kept even if the app is left meanwhile.
state.length=0;
effects=true;
const kept=[],shutterCalls=[];
let store=()=>{};
const pressing=count=>({...adjustable,count,durable:true,onShoot:()=>shutterCalls.push('press'),
 onCapture:(first,rest,shotAt)=>{kept.push([first,...rest].map(frame=>frame.uri));assert.ok(Math.abs(Date.now()-shotAt)<2000);return new Promise(resolve=>{store=resolve;});}});
const tick=()=>new Promise(resolve=>setTimeout(resolve));
let file=0;
shoot=async()=>({filePath:'/cache/'+file++ +'.jpg',width:40,height:30,orientation:'up'});
layout();
const trigger=count=>render(pressing(count)).labels['Capturar foto'];
render(pressing(1)).skia.onStarted();
trigger(1).onPress();
await tick();
assert.equal(trigger(1).disabled,true);
store();
await tick();
assert.equal(trigger(1).disabled,false);
trigger(1).onPress();
await tick();
store();
await tick();
assert.deepEqual([kept,shutterCalls.length],[[['file:///cache/0.jpg'],['file:///cache/1.jpg']],2]);
// The session is interrupted between two frames of a burst.
shoot=async()=>{render(pressing(3)).skia.onError(new Error('interrupted'));return {filePath:'/cache/burst.jpg',width:40,height:30,orientation:'up'};};
trigger(3).onPress();
await tick();
assert.deepEqual(kept.at(-1),['file:///cache/burst.jpg']);
store();
await tick();
// The camera of a composition belongs to a panel that may be gone, so there the frames are dropped.
state.length=0;
shoot=async()=>{render().skia.onError(new Error('interrupted'));return {filePath:'/cache/late.jpg',width:40,height:30,orientation:'up'};};
render().skia.onStarted();
let late=0;
render({onCapture:async()=>{late++;}}).labels['Capturar foto'].onPress();
await tick();
assert.equal(late,0);

state.length=0;
checkDials(()=>render({deck:'profiles'}),device);
process.exit(0);
