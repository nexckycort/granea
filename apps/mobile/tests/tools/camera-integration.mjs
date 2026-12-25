// Isolate native mocks from other Bun suites. Render the real camera component
// with a small hook host and inspect the props sent to both native views.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const state=[];
let cursor=0;
let focused=true;
/** The shutter needs the camera to be mounted. Elsewhere effects do not run. */
let effects=false;
let settingsOpened=0;
const platform={OS:'android'};
const hooks={
 useState(initial){
  const i=cursor++;
  if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
  return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;}];
 },
 useEffect(run,deps=[]){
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
mock.module('react-native',()=>({
 AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Platform:platform,StyleSheet:{create:x=>x},
 useWindowDimensions:()=>({width:400,height:800}),ScrollView:'scroll',View:'view',Image:'image',Alert:{},
}));
let permission={hasPermission:true};
let photoOptions;
let shoot=()=>Promise.reject(new Error('no camera'));
const photoOutput={capturePhotoToFile:()=>shoot()};
const device={minZoom:1,maxZoom:5,minExposureBias:-2,maxExposureBias:2,supportsExposureBias:true,supportsFPS:()=>false,supportsSpeedQualityPrioritization:false};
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
mock.module('../../src/components/ui/dialog',()=>({showDialog:()=>{}}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/lib/permissions',()=>({openSettings:()=>{settingsOpened++;}}));
mock.module('../../src/camera/camera-permission',()=>({CameraPermission:'permission'}));
mock.module('../../src/components/ui/empty-state',()=>({EmptyState:'empty'}));
const {LivePhotoCamera}=await import('../../src/camera/live-photo-camera.tsx');
function render(extra={}){
 cursor=0;
 const views={labels:{},texts:[]};
 function visit(item){
  if(Array.isArray(item))return item.forEach(visit);
  if(typeof item==='string')views.texts.push(item);
  if(!item?.props)return;
  // Components without state render in place, so their controls are found like the rest.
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
const shooting=count=>({...adjustable,count,durable:true,onShoot:()=>shutterCalls.push('press'),
 onCapture:(first,rest,shotAt)=>{kept.push([first,...rest].map(frame=>frame.uri));assert.ok(Math.abs(Date.now()-shotAt)<2000);return new Promise(resolve=>{store=resolve;});}});
const tick=()=>new Promise(resolve=>setTimeout(resolve));
let file=0;
shoot=async()=>({filePath:'/cache/'+file++ +'.jpg',width:40,height:30,orientation:'up'});
layout();
const trigger=count=>render(shooting(count)).labels['Capturar foto'];
render(shooting(1)).skia.onStarted();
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
shoot=async()=>{render(shooting(3)).skia.onError(new Error('interrupted'));return {filePath:'/cache/burst.jpg',width:40,height:30,orientation:'up'};};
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
process.exit(0);
