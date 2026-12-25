import {expect,test} from 'bun:test';
import type {SkImage} from '@shopify/react-native-skia';
import {paint,photoStages,renderPhoto} from './fixtures/photo-render';
import {freshEdit,type Edit} from '../src/editor/model';
import {denoiseSamples,denoiseSource,denoiseUniforms} from '../src/render/cleanup-shader';
import {hazeMap} from '../src/render/haze-map';

const random=(x:number,y:number,seed:number)=>{
 let h=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(seed+1,2147483647);
 h=Math.imul(h^h>>>13,1274126177);
 return ((h^h>>>16)>>>0)/2**32-.5;
};
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
const spread=(values:number[])=>{const middle=mean(values);return Math.sqrt(mean(values.map(v=>(v-middle)**2)));};
const light=(data:Uint8Array,i:number)=>.2126*data[i*4]!+.7152*data[i*4+1]!+.0722*data[i*4+2]!;
const cleanup=(dehaze:number,noise:number)=>({cleanup:{dehaze,noise}});
const byte=(value:number)=>Math.round(Math.min(255,Math.max(0,value)));

/** Levels of a window of the finished photo. */
function look(photo:SkImage,edit:Partial<Edit>,window:{x:number;y:number;width:number;height:number},width=photo.width(),height=photo.height(),second?:SkImage){
 const {data,stages}=renderPhoto(photo,edit,width,height,{second,window});
 const all=Array.from({length:data.length/4},(_,i)=>i);
 const levels=all.map(i=>light(data,i));
 return {data,stages,levels,level:mean(levels),grain:spread(levels),tint:spread(all.map(i=>data[i*4]!-levels[i]!))};
}

test('neutral cleanup leaves the photo and its stages untouched',()=>{
 const photo=paint(320,240,(u,v)=>[u*255,v*255,120].map(byte)),window={x:140,y:100,width:32,height:32};
 const plain=look(photo,{},window);
 for(const edit of [cleanup(0,0),{cleanup:undefined}]){
  const result=look(photo,edit,window);
  expect(result.data).toEqual(plain.data);
  expect(result.stages).toBe(1);
 }
},30_000);

test('noise falls, color noise the most, while an edge stays where it was',()=>{
 // The size of the editor preview. Independent noise per channel holds both brightness and color noise.
 const photo=paint(1280,320,(u,_v,x,y)=>[0,1,2].map(channel=>byte((u<.5?90:170)+random(x,y,channel)*36)));
 const flat={x:300,y:120,width:40,height:40};
 const before=look(photo,{},flat),strong=look(photo,cleanup(0,100),flat),mild=look(photo,cleanup(0,30),flat);
 expect(strong.grain).toBeLessThan(before.grain*.5);
 expect(strong.tint).toBeLessThan(before.tint*.4);
 expect(mild.tint/before.tint).toBeLessThan(mild.grain/before.grain);
 expect(strong.grain).toBeLessThan(mild.grain);
 expect(Math.abs(strong.level-before.level)).toBeLessThan(2);
 const column=(x:number)=>look(photo,cleanup(0,100),{x,y:60,width:1,height:200}).level;
 expect(column(640)-column(639)).toBeGreaterThan(70);
},30_000);

test('noise is removed before sharpening, so sharpening does not bring it back',()=>{
 const photo=paint(320,240,(_u,_v,x,y)=>[0,1,2].map(channel=>byte(120+(random(x>>1,y>>1,channel)+random(x,y,channel))*30)));
 const flat={x:140,y:100,width:32,height:32};
 const sharp=look(photo,{sharpness:80},flat),clean=look(photo,{sharpness:80,...cleanup(0,100)},flat);
 expect(clean.grain).toBeLessThan(sharp.grain*.7);
 // The filter and the sharpening never share a program.
 expect(clean.stages).toBe(2);
 expect(denoiseSource.split('photo.eval(').length-1).toBe(denoiseSamples);
},30_000);

/** Hills that fade into a pale veil toward the top, with a clear, dark tree against the sky. */
const scene=(width:number,height:number)=>paint(width,height,(u,v)=>{
 if(u>.7&&u<.8&&v>.2)return [28,30,26];
 if(v<.3)return [214,218,222];
 const texture=Math.sin(u*70)*Math.sin(v*50)>0?150:60;
 const depth=(1-v)/.7*.75;
 return [texture,texture+8,texture-10].map((c,i)=>byte(c*(1-depth)+[214,218,222][i]!*depth));
});

test('dehazing restores contrast without burning the sky or drawing a halo, and negative values add haze',()=>{
 const photo=scene(480,360);
 const hills={x:100,y:125,width:60,height:40},sky={x:200,y:80,width:24,height:16};
 const at=(dehaze:number,window:typeof hills)=>look(photo,cleanup(dehaze,0),window);
 expect(at(100,hills).grain).toBeGreaterThan(at(0,hills).grain*1.4);
 expect(at(-100,hills).grain).toBeLessThan(at(0,hills).grain*.8);
 const open=at(100,sky).level;
 expect(Math.abs(open-at(0,sky).level)).toBeLessThan(12);
 // The sky right next to the tree, and across its whole width, keeps the level of the open sky.
 for(const x of [300,320,334])expect(Math.abs(at(100,{x,y:80,width:1,height:16}).level-open)).toBeLessThan(5);
},30_000);

test('greys stay neutral and skin keeps its hue',()=>{
 const grey=paint(320,240,(u,v)=>{const value=byte(40+u*150+v*50);return [value,value,value];});
 for(const edit of [cleanup(100,0),cleanup(-100,0),cleanup(0,100),cleanup(60,60)]){
  const {data}=look(grey,edit,{x:0,y:100,width:320,height:4});
  let worst=0;
  for(let i=0;i<data.length;i+=4)worst=Math.max(worst,Math.abs(data[i]!-data[i+1]!),Math.abs(data[i+2]!-data[i+1]!));
  expect(worst).toBeLessThanOrEqual(2);
 }
 const {data}=look(paint(320,240,()=>[204,158,133]),cleanup(50,0),{x:100,y:100,width:1,height:1});
 const [r,g,b]=[data[0]!,data[1]!,data[2]!];
 expect((g-b)/(r-b)).toBeCloseTo((158-133)/(204-133),1);
 expect(204-r).toBeLessThan(40);
},30_000);

test('cleanup matches between a preview and a 3x export, also with a square crop',()=>{
 const small=scene(480,360),large=scene(1440,1080);
 for(const crop of ['Libre','1:1']){
  const w=crop==='1:1'?360:480,h=360;
  // A corner of the tree, sky and hills.
  const window={x:w*.7-24|0,y:88,width:40,height:40};
  const edit={crop,...cleanup(70,60)};
  const preview=look(small,edit,window,w,h).levels,plain=look(small,{crop},window,w,h).levels;
  const output=look(large,edit,{x:window.x*3,y:window.y*3,width:120,height:120},w*3,h*3).levels;
  let difference=0,effect=0;
  for(let y=0;y<40;y++)for(let x=0;x<40;x++){
   let sum=0;
   for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)sum+=output[(y*3+dy)*120+x*3+dx]!;
   difference+=Math.abs(preview[y*40+x]!-sum/9);
   effect+=Math.abs(preview[y*40+x]!-plain[y*40+x]!);
  }
  expect(effect/1600).toBeGreaterThan(4);
  expect(difference).toBeLessThan(effect*.25);
 }
},30_000);

test('a crop keeps the radius of the filter square on the photo',()=>{
 // A 2:1 photo squeezed into a square needs half the radius across.
 expect(denoiseUniforms(50,1280,960,4/3).reach.map(Math.round)).toEqual([1,1]);
 expect(denoiseUniforms(50,3840,2880,4/3).reach.map(Math.round)).toEqual([3,3]);
 const [x,y]=denoiseUniforms(50,1000,1000,2).reach;
 expect(y!/x!).toBeCloseTo(2,5);
});

test('a composition cleans both photos and needs no haze map',()=>{
 const noisy=(seed:number)=>paint(320,214,(_u,_v,x,y)=>[0,1,2].map(channel=>byte(120+random(x>>1,y>>1,channel+seed)*40)));
 const framing={x:0,y:0,zoom:1,rotation:0};
 const composition={kind:'half-frame' as const,source:{uri:'b',preview:'b',width:320,height:214},first:framing,second:framing,blend:'Normal' as const,opacity:100,swapped:false};
 const first=noisy(0),second=noisy(7);
 for(const x of [60,220]){
  const window={x,y:90,width:32,height:32};
  const plain=look(first,{composition},window,320,214,second),clean=look(first,{composition,...cleanup(40,100)},window,320,214,second);
  expect(clean.tint).toBeLessThan(plain.tint*.85);
 }
},30_000);

test('an export refuses to drop dehazing, and a preview waits for its map',()=>{
 const image=paint(320,240,()=>[120,120,120]);
 const input={image,edit:{...freshEdit(),...cleanup(50,0)},width:320,height:240,sourceW:320,sourceH:240};
 const own=<T,>(value:T)=>value;
 expect(()=>photoStages(input).stages[0]!.build(own,()=>undefined)).toThrow('neblina');
 expect(()=>photoStages({...input,preview:{}}).stages[0]!.build(own,()=>undefined)).not.toThrow();
});

test('the haze map follows edges and bounds the brightness of the veil',()=>{
 const width=60,height=40,data=new Uint8Array(width*height*4);
 for(let i=0;i<width*height;i++)data.fill(i%width<30?230:20,i*4,i*4+4);
 const map=hazeMap(data,width,height);
 expect(map.airlight).toBeCloseTo(230/255,1);
 const veil=(x:number,y:number)=>{
  const i=(20*width+x)*4;
  return map.bytes[i]!/255+(map.bytes[i+2]!/255*2-1)*(y-map.bytes[i+1]!/255);
 };
 expect(veil(29,230/255)).toBeGreaterThan(.75);
 expect(veil(30,20/255)).toBeLessThan(.2);
 expect(hazeMap(new Uint8Array(400),10,10).airlight).toBeCloseTo(.7,5);
});
