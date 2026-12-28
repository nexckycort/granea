// Renders the real touch layer with a small hook host and sends it finger events.
import {jest,mock} from 'bun:test';
import assert from 'node:assert/strict';
import {beginRender,useRef,useState} from './hook-state.mjs';
mock.module('lucide-react-native',()=>({SunMedium:'sun'}));
mock.module('react',()=>({useState,useRef,useEffect(){},useImperativeHandle(){}}));
mock.module('react-native',()=>({Platform:{OS:'android'},View:'view',StyleSheet:{create:x=>x}}));
mock.module('react-native-reanimated',()=>({default:{View:'animated'},useAnimatedStyle:()=>({}),useSharedValue:()=>({get:()=>0,set(){}}),
 withDelay(){},withSequence(){},withSpring(){},withTiming(){}}));
const felt=[];
mock.module('../../src/components/ui/haptics',()=>({haptic:kind=>felt.push(kind)}));
mock.module('../../src/components/ui/motion',()=>({dur:{},spring:{}}));
mock.module('../../src/components/ui/ui',()=>({Txt:'txt'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/lib/use-latest',()=>({useLatest:value=>{const ref=useRef(value);ref.current=value;return ref;}}));
const {ViewfinderTouch}=await import('../../src/camera/viewfinder-touch.tsx');
const {formatStride,holdDelay}=await import('../../src/camera/viewfinder-gesture.ts');

const steps=['9:16','2:3','3:4','1:1','3:2'];
let selected,zoom=1,exposure;
const focused=[],changes=[];
function render(){
 beginRender();
 const views={};
 const visit=item=>{
  if(Array.isArray(item))return item.forEach(visit);
  if(!item?.props)return;
  if(item.props.onResponderGrant)views.touch=item.props;
  if(item.type==='txt')views.label=item.props.children;
  visit(item.props.children);
 };
 visit(ViewfinderTouch({exposure,focus:point=>focused.push(point),zoom:{value:zoom,range:{min:1,max:5},change:value=>{zoom=value;}},
  formats:{selected,shown:selected??'3:2',steps,change:format=>{changes.push(format);selected=format;}}}));
 return views;
}
const event=(...touches)=>({nativeEvent:{locationX:20,locationY:30,pageX:touches[0]?.[0],pageY:touches[0]?.[1],touches:touches.map(([pageX,pageY])=>({pageX,pageY}))}});
const press=()=>render().touch.onResponderGrant(event([100,300]));
const move=(...touches)=>render().touch.onResponderMove(event(...touches));
const release=()=>render().touch.onResponderRelease();
jest.useFakeTimers();
const wait=()=>jest.advanceTimersByTimeAsync(holdDelay);

press();release();
await wait();
assert.deepEqual([focused,changes,render().label],[[{x:20,y:30}],[],undefined]);

// Holding names the format. Letting go there neither changes it nor focuses.
press();await wait();
assert.equal(render().label,'3:2');
assert.equal(render().touch.onResponderTerminationRequest(),false);
release();
assert.deepEqual([focused.length,changes.length,render().label],[1,0,undefined]);

// Each stride up is one taller format, and coming back restores the format of the profile, not a chosen 3:2.
felt.length=0;
press();await wait();
move([100,300-formatStride]);
assert.deepEqual([selected,render().label],['1:1','1:1']);
move([100,300-formatStride*2]);
assert.equal(selected,'3:4');
assert.deepEqual(felt,['hold','tick','tick']);
move([100,300]);
assert.equal(selected,undefined);
move([100,300-formatStride]);
release();
assert.equal(selected,'1:1');

// A second finger, even one that rests still, takes the format back and then zooms.
press();await wait();
move([100,300+formatStride]);
assert.equal(selected,'3:2');
render().touch.onResponderStart(event([100,344],[100,444]));
assert.deepEqual([selected,render().label],['1:1',undefined]);
move([100,344],[100,544]);
assert.equal(zoom,2);
move([100,200]);
release();
assert.deepEqual([selected,focused.length],['1:1',1]);

// A move or a second finger before the hold fires leaves the format alone.
changes.length=0;
press();move([100,280]);await wait();move([100,100]);release();
press();render().touch.onResponderStart(event([100,300],[100,400]));await wait();move([100,100]);release();
press();render().touch.onResponderTerminate();await wait();
assert.deepEqual([changes,render().label,focused.length],[[],undefined,1]);
let ev=0;
exposure={value:0,min:-3,max:3,change:value=>{ev=value;exposure.value=value;}};
press();move([100,250]);assert.equal(ev,1);
await wait();move([100,40]);assert.equal(ev,3);
move([100,550]);assert.equal(ev,-3);
move([100,300]);assert.equal(ev,0);
release();
assert.equal(changes.length,0);
press();move([100,300],[100,400]);move([100,240]);release();
assert.equal(ev,0);
process.exit(0);
