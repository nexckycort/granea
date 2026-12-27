import {jest,mock} from 'bun:test';
import assert from 'node:assert/strict';

const slots=[];
let cursor=0;
const changed=(i,deps)=>!slots[i]||deps.some((v,j)=>!Object.is(v,slots[i].deps[j]));
mock.module('react',()=>({
 useState(initial){
  const i=cursor++;
  slots[i]??={value:initial};
  return [slots[i].value,value=>{slots[i].value=value;}];
 },
 useMemo(fn,deps){
  const i=cursor++;
  if(changed(i,deps))slots[i]={value:fn(),deps};
  return slots[i].value;
 },
 useEffect(fn,deps){
  const i=cursor++;
  if(!changed(i,deps))return;
  slots[i]?.dispose?.();
  slots[i]={dispose:fn(),deps};
 },
}));
const t=x=>x,recipe={name:'demo'};
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>t}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unexpected sample')}));
mock.module('../../src/presets/preset-qr',()=>({encodePresetQr:(_,author)=>author,decodePresetQr:()=>recipe,recipeAuthor:()=>''}));
const comparisons=new Map();
mock.module('../../src/presets/qr-card',()=>({
 renderComparison:photo=>{
  const task=Promise.withResolvers();
  comparisons.set(photo,task);
  return task.promise;
 },
 drawQrCard:async(code,comparison)=>comparison.uri+'-'+code,
}));
const {useQrCard}=await import('../../src/presets/use-qr-card');
function draw(photo,author='author'){
 cursor=0;
 return useQrCard(recipe,author,photo);
}
async function finish(photo){
 comparisons.get(photo).resolve({uri:photo});
 await jest.advanceTimersByTimeAsync(0);
 draw(photo);
 await jest.advanceTimersByTimeAsync(400);
 assert.equal(draw(photo).uri,photo+'-author');
}
jest.useFakeTimers();
draw('A');
await finish('A');
assert.equal(draw('B').uri,undefined);
assert.equal(draw('B').preview,undefined);
comparisons.get('B').reject(new Error('decode failed'));
await jest.advanceTimersByTimeAsync(0);
assert.equal(draw('B').error,'decode failed');
assert.equal(draw('B').uri,undefined);
draw('C');
draw('D');
await finish('D');
comparisons.get('C').resolve({uri:'C'});
await jest.advanceTimersByTimeAsync(0);
assert.equal(draw('D').uri,'D-author');
assert.equal(draw('D','updated').uri,undefined);
jest.useRealTimers();
