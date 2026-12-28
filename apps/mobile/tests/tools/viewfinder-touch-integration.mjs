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
mock.module('../../src/components/ui/motion',()=>({dur:{base:200},spring:{}}));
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
  if(item.type==='animated')views.position=item.props.style[1];
  if(item.props.style?.height===114)views.meter=item.props.style;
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
// Tap to focus, then grab the sun repeatedly without moving the focus or selecting a format.
render().touch.onLayout({nativeEvent:{layout:{width:360}}});
function down(x,y){
 const e=event([x,y]);
 Object.assign(e.nativeEvent,{locationX:x,locationY:y});
 render().touch.onResponderGrant(e);
}
down(180,300);release();
const count=focused.length;
assert.equal(render().meter.left,76);
for(const delta of [-50,50]){
 down(235,300);
 await wait();
 assert.equal(render().label,undefined);
 move([235,300+delta]);release();
 assert.equal(ev,delta<0?1:0);
 assert.deepEqual(render().position,{left:146,top:266});
 assert.equal(focused.length,count);
}
down(170,290);move([170,240]);release();
assert.equal(focused.length,count);
assert.equal(ev,1);
down(235,285);render().touch.onResponderTerminate();
assert.equal(ev,1);
down(235,285);move([237,287]);release();
assert.equal(ev,0);
assert.equal(focused.length,count);
down(235,300);move([235,350]);release();
assert.equal(ev,-1);
down(180,300);release();
assert.equal(ev,0);
assert.equal(focused.length,count+1);
down(235,300);move([235,250]);release();
assert.equal(ev,1);
down(355,310);release();
assert.equal(ev,0);
assert.deepEqual(focused.at(-1),{x:355,y:310});
assert.ok(render().position.left+render().meter.left+26<=360);
await jest.advanceTimersByTimeAsync(2200);
down(235,300);move([235,250]);release();
assert.deepEqual(focused.at(-1),{x:235,y:300});
assert.equal(ev,1);
await jest.advanceTimersByTimeAsync(2200);
down(100,200);release();
assert.equal(ev,0);
assert.deepEqual(focused.at(-1),{x:100,y:200});
process.exit(0);
