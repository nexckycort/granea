import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {photoSelection} from '../../src/library/photo-selection';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
// Enough of React to keep hooks between renders: one slot per hook call, and effects that run after the render.
let slots=[],at=0,effects=[];
const slot=initial=>{const index=at++;if(!(index in slots))slots[index]=initial();return slots[index];};
mock.module('react',()=>({
 memo:inner=>({memo:true,inner}),
 useRef:value=>slot(()=>({current:value})),
 useLayoutEffect:effect=>{effects.push(effect);},
 useCallback(fn,deps){
  const kept=slot(()=>({fn,deps}));
  if(deps.some((value,index)=>!Object.is(value,kept.deps[index]))){kept.fn=fn;kept.deps=deps;}
  return kept.fn;
 },
}));
mock.module('../../src/library/thumbnail',()=>({Thumbnail:'thumbnail'}));
mock.module('../../src/library/photo-tile',()=>({PhotoTile:'tile'}));
mock.module('../../src/render/engine',()=>({PhotoRender:'render'}));
mock.module('../../src/components/ui/ui',()=>({Txt:'txt'}));
mock.module('../../src/theme/theme',()=>({C:{}}));
const {LibraryPhoto}=await import('../../src/library/library-photo.tsx');
const {usePhotoCells,photoKey}=await import('../../src/library/photo-cells.tsx');

const photos=['a','b','c'].map(id=>({id,name:id,history:[{}],favorite:false}));
let mode={kind:'browse'},opened=[];
const toggle=photo=>{mode=photoSelection(mode,{type:'toggle',id:photo.id});};
// Like the roll: new functions on every render, and a new set only when the marks change.
const none=[];
let ids,marked=new Set();
function render(select=toggle){
 const selecting=mode.kind==='batch',now=selecting?mode.ids:none;
 if(now!==ids){ids=now;marked=new Set(now);}
 at=0;
 const cell=usePhotoCells({width:100,selecting,marked,press:(photo,from)=>selecting?toggle(photo):opened.push([photo.id,from]),select});
 for(const effect of effects.splice(0))effect();
 return {cell,frames:photos.map((item,index)=>cell({item,index}))};
}
// React.memo skips a frame whose props are the same values as before.
const same=(before,after)=>Object.keys({...before.props,...after.props}).every(key=>Object.is(before.props[key],after.props[key]));
const redrawn=(before,after)=>photos.filter((_,index)=>!same(before.frames[index],after.frames[index])).map(photo=>photo.id);

assert.equal(LibraryPhoto.memo,true);
assert.equal(photoKey(photos[1]),'b');
const first=render();
assert.ok(first.frames.every(frame=>frame.type===LibraryPhoto));

// A render for another reason, such as a sheet opening, keeps the list and every frame.
const again=render();
assert.equal(again.cell,first.cell);
assert.deepEqual(redrawn(first,again),[]);

// A tap opens the photo from where it is.
first.frames[0].props.press(photos[0],{x:1});
assert.deepEqual(opened,[['a',{x:1}]]);

// Starting a selection shows the empty mark on every frame.
first.frames[1].props.select(photos[1]);
assert.deepEqual(mode.ids,['b']);
const selecting=render();
assert.deepEqual(redrawn(again,selecting),['a','b','c']);
assert.equal(selecting.frames[1].props.checked,true);

// Marking or clearing one photo redraws only its frame.
selecting.frames[2].props.press(photos[2]);
assert.deepEqual(mode.ids,['b','c']);
const two=render();
assert.deepEqual(redrawn(selecting,two),['c']);
two.frames[1].props.press(photos[1]);
const one=render();
assert.deepEqual(redrawn(two,one),['b']);
assert.deepEqual(one.frames.map(frame=>frame.props.checked),[false,false,true]);

// A frame drawn before the selection began still acts on the current state.
first.frames[0].props.press(photos[0],{x:2});
assert.deepEqual(mode.ids,['c','a']);
assert.equal(opened.length,1);

// Leaving the selection opens photos again.
mode=photoSelection(mode,{type:'finish'});
const browsing=render();
browsing.frames[2].props.press(photos[2],{x:3});
assert.deepEqual(opened.at(-1),['c',{x:3}]);
assert.deepEqual(browsing.frames.map(frame=>frame.props.checked),[false,false,false]);

// While a tool asks for one photo, holding does not start a selection.
const choosing=render(null);
assert.equal(choosing.frames[0].props.select,undefined);
assert.ok(!LibraryPhoto.inner({...choosing.frames[0].props}).props.select);

// The frame hands its own photo to the shared functions, and keeps the label and number.
const calls=[];
const tile=LibraryPhoto.inner({photo:photos[1],index:1,width:100,selecting:false,checked:false,press:(photo,from)=>calls.push(['press',photo.id,from]),select:photo=>calls.push(['select',photo.id])}).props;
tile.press({x:4});tile.select();
assert.deepEqual(calls,[['press','b',{x:4}],['select','b']]);
assert.equal(tile.name,'b');
assert.deepEqual(tile.style,{width:100,height:118});
