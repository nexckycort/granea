// Runs the real preview hook and area cache with a minimal React, and counts the strokes that are replayed.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const slots=[],effects=[];
let cursor=0,changed=false;
const stale=(old,deps)=>!old||old.deps.some((value,i)=>!Object.is(value,deps[i]));
mock.module('react',()=>({
 useState(initial){
  const i=cursor++;
  if(!(i in slots))slots[i]=initial;
  return [slots[i],next=>{slots[i]=next(slots[i]);changed=true;}];
 },
 useMemo(make,deps){
  const i=cursor++;
  if(stale(slots[i],deps))slots[i]={deps,value:make()};
  return slots[i].value;
 },
 useEffect(run,deps){
  const i=cursor++,old=slots[i];
  if(!stale(old,deps))return;
  const effect={deps};
  slots[i]=effect;
  effects.push(()=>{old?.stop?.();effect.stop=run();});
 },
}));
mock.module('../../src/masks/mask-files',()=>({
 dataImage:(pixels,width,height)=>({pixels,width,height}),
 readArea:()=>Promise.reject(new Error('No files here')),
}));
const raster={...await import('../../src/masks/mask-raster')};
let strokes=0;
mock.module('../../src/masks/mask-raster',()=>({...raster,applyStroke(area,stroke){strokes++;return raster.applyStroke(area,stroke);}}));
const {useMaskTexture}=await import('../../src/masks/mask-texture');
const {foundArea,newArea,newMask}=await import('../../src/masks/mask-model');

const painted=(id,count,row)=>newMask(id,{...newArea('Pintada'),strokes:Array.from({length:count},(_,i)=>({path:[.1,row,.1+i/100,row],size:.05,add:true}))});
function render(masks){
 cursor=0;
 const image=useMaskTexture(masks,320,240);
 for(const effect of effects.splice(0))effect();
 return image;
}
/** Renders until nothing is left to do, as React does when the state changes. */
async function settle(masks){
 let image=render(masks);
 for(let quiet=0;quiet<5;){
  const before=strokes;
  await new Promise(resolve=>setTimeout(resolve,5));
  if(changed){changed=false;image=render(masks);quiet=0;}
  else quiet=strokes===before?quiet+1:0;
 }
 return image;
}
const counts=[];
async function check(name,list){
 let masks=list;
 const total=list.reduce((sum,mask)=>sum+mask.area.strokes.length,0);
 strokes=0;
 const opened=await settle(masks);
 counts.push(`${name}: open ${opened?'shown':'missing'}, ${strokes} replayed`);
 const slider=[];
 for(let step=1;step<=3;step++){
  strokes=0;
  masks=masks.map((mask,i)=>i?mask:{...mask,exposure:step*10});
  const image=render(masks);
  slider.push(image===opened&&!!image);
  await settle(masks);
  counts.push(`  slider ${step} ${image?'shown':'missing'}, ${strokes} replayed`);
 }
 return {name,total,opened,slider};
}
const results=[];
for(const sizes of [[10,10],[10,24],[30,30],[60,60,60,60,60,60]])
 results.push(await check(sizes.join('+'),sizes.map((size,i)=>painted(sizes.join('-')+i,size,(i+1)/8))));
if(process.argv.includes('--print'))console.log(counts.join('\n'));
for(const {name,opened,slider} of results){
 assert.ok(opened,name+': the masks are missing after opening the photo');
 assert.deepEqual(slider,[true,true,true],name+': a slider step lost the image');
}
assert.ok(counts.filter(line=>line.startsWith('  ')).every(line=>line.endsWith(' 0 replayed')),counts.join('\n'));
assert.deepEqual(counts.filter(line=>!line.startsWith('  ')).map(line=>Number(line.match(/, (\d+) /)[1])),results.map(item=>item.total));

// Moving a slider while the masks load must not start them again for every step.
const busy=[painted('busy0',30,.3),painted('busy1',30,.6)];
strokes=0;
for(let step=0;step<20;step++){
 render(busy.map(mask=>({...mask,exposure:step})));
 await new Promise(resolve=>setTimeout(resolve,0));
}
assert.ok(await settle(busy));
assert.equal(strokes,60);

// A photo whose area file is gone keeps its preview, and the next photo still loads.
const warn=console.warn;
let warnings=0;
console.warn=()=>{warnings++;};
assert.equal(await settle([newMask('gone',foundArea('Sujeto','file:///gone.png'))]),null);
console.warn=warn;
assert.equal(warnings,1);
assert.ok(await settle([painted('next',30,.9)]));
