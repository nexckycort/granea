// Isolate native mocks from other Bun suites. Render the real camera component
// with a small hook host and inspect the props sent to both native views.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const state=[];
let cursor=0;
let focused=true;
let settingsOpened=0;
const platform={OS:'android'};
const hooks={
 useState(initial){
  const i=cursor++;
  if(!(i in state))state[i]=initial;
  return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;}];
 },
 useEffect(){},useRef:current=>hooks.useState({current})[0],useMemo:fn=>fn(),
 createElement:(type,props,...children)=>({type,props:{...props,children}}),
};
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react',()=>({...hooks,default:hooks}));
mock.module('react-native',()=>({
 AppState:{currentState:'active'},Platform:platform,StyleSheet:{create:x=>x},
 useWindowDimensions:()=>({width:400,height:800}),ScrollView:'scroll',View:'view',Image:'image',Alert:{},
}));
let permission={hasPermission:true};
const device={minZoom:1,maxZoom:5,minExposureBias:-2,maxExposureBias:2,supportsExposureBias:true};
mock.module('react-native-vision-camera',()=>({
 Camera:'native',useCameraDevice:()=>device,useCameraPermission:()=>permission,usePhotoOutput:()=>({}),
}));
mock.module('react-native-vision-camera-skia',()=>({SkiaCamera:'skia'}));
mock.module('expo-router',()=>({useIsFocused:()=>focused}));
mock.module('expo-file-system',()=>({File:class{}}));
mock.module('lucide-react-native',()=>({Camera:'camera',CameraOff:'camera-off',SwitchCamera:'switch',Zap:'flash',ZapOff:'off'}));
mock.module('../../src/camera/gear',()=>({Guides:'guides'}));
mock.module('../../src/camera/viewfinder-touch',()=>({ViewfinderTouch:'touch',ShutterBlink:'blink'}));
mock.module('../../src/camera/finder-guide',()=>({FinderGuide:'finder'}));
mock.module('../../src/signature/signature-ui',()=>({SignatureGuide:'signature'}));
mock.module('../../src/camera/live-camera-renderer',()=>({createLiveFrameRenderer:()=>()=>{}}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Chips:'chips',Control:'control',IconButton:'icon',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/components/ui/dialog',()=>({showDialog:()=>{}}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/lib/permissions',()=>({openSettings:()=>{settingsOpened++;}}));
mock.module('../../src/camera/camera-permission',()=>({CameraPermission:'permission'}));
mock.module('../../src/components/ui/empty-state',()=>({EmptyState:'empty'}));
const {LivePhotoCamera}=await import('../../src/camera/live-photo-camera.tsx');
function render(extra={}){
 cursor=0;
 const views={};
 function visit(item){
  if(Array.isArray(item))return item.forEach(visit);
  if(!item?.props)return;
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
const shutter=()=>[render().press].flat().find(props=>props.accessibilityLabel==='Capturar foto');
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
const switchCamera=()=>{const buttons=[];const visit=item=>{
 if(Array.isArray(item))item.forEach(visit);
 else if(item?.props){if(item.props.label==='Cambiar cámara')buttons.push(item.props);visit(item.props.children);}
};cursor=0;visit(LivePhotoCamera({gear:{},look:{profile:'field',seed:1,temperature:0,exposure:0},timer:0}));buttons[0].onPress();};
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
