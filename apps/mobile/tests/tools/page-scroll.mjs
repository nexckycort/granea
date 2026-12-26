import {mock} from 'bun:test';
import assert from 'node:assert/strict';

let page=0,position=0;
const list={scrollTo:({x})=>{position=x;}};
mock.module('react',()=>({
 useState:()=>[page,value=>{page=value;}],
 useRef:value=>({current:value===null?list:value}),
 useEffect:effect=>effect(),
 useLayoutEffect:effect=>effect(),
}));
const {usePageScroll}=await import('../../src/collage/use-page-scroll');
const render=(count=3,preview=false)=>usePageScroll(count,300,30,preview,false);
const at=pageX=>({nativeEvent:{pageX}});
function swipe(from,to,cancel=false){
 const handlers=render().gestures(()=>{});
 assert.equal(handlers.onStartShouldSetResponder(),true);
 assert.equal(handlers.onResponderGrant(at(from)),true);
 handlers.onResponderMove(at(to));
 if(cancel)handlers.onResponderTerminate();
 else handlers.onResponderRelease(at(to));
 return [page,position];
}
assert.deepEqual(swipe(40,250),[0,0]);
assert.deepEqual(swipe(250,40),[1,300]);
assert.deepEqual(swipe(250,240),[1,300]);
assert.deepEqual(swipe(250,40,true),[1,300]);
assert.deepEqual(swipe(250,40),[2,624]);
assert.deepEqual(swipe(250,40),[2,624]);
assert.deepEqual(swipe(40,250),[1,300]);
render().jump(3);
render(4);
assert.equal(position,924);
assert.equal(render(4,true).gestures(()=>{}).onStartShouldSetResponder(),false);
assert.equal(position,900);
