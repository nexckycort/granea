import {newMask} from '../src/masks/mask-model';
import {neutralEyes} from '../src/makeup/eye-tools';
import {portableRecipe,decodeRecipe} from '../src/presets/recipe-file';
import {readFileSync} from 'node:fs';
import {expect,test} from 'bun:test';
import {builtInRecipes,freshEdit,type Edit,type Recipe} from '../src/editor/model';
import {validateCube} from '../src/presets/cube-lut';
import {parseLightroomPreset} from '../src/presets/lightroom-file';
import {lightroomRecipe} from '../src/presets/lightroom-preset';
import {decodePresetQr,encodePresetQr,maxQrBytes,recipeAuthor} from '../src/presets/preset-qr';
import {centerLuma,qrModules,readQr} from '../src/presets/qr-image';

const recipe=(edit:Partial<Edit>,extra:Partial<Recipe>={}):Recipe=>
 ({id:'local',name:'Día cálido 🌞',description:'Preset personalizado',edit:{...freshEdit(),...edit},...extra});
const invalid='Este código QR no contiene un preset de Granea.';
const wrap=(value:unknown)=>'GRANEA1:'+JSON.stringify(value);

/** Rasterizes a code as the card does, on white and at `scale` pixels per module. */
function raster(text:string,scale:number){
 const modules=qrModules(text);
 const size=modules.length*scale;
 const luma=new Uint8Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const dark=modules[Math.floor(y/scale)]![Math.floor(x/scale)];
  luma[y*size+x]=dark?20:240;
 }
 return {luma,size};
}

test('presets keep their look, name, category, strength and author through a QR code',()=>{
 const source=recipe({filter:'F400',exposure:12.5,curves:{...freshEdit().curves,R:[.05,.25,.5,.75,1]},
  hsl:{...freshEdit().hsl,Azul:[10,-20,5]},
  layers:[{id:'long-local-identifier',type:'bloom',amount:35,intensity:80,enabled:true,radius:30,threshold:60}]},
 {category:'Retratos',strength:70});
 const decoded=decodePresetQr(encodePresetQr(source,' Ana Peña '));
 expect(decoded.edit).toEqual({...source.edit,layers:[{...source.edit.layers![0]!,id:'0'}]});
 expect(decoded).toMatchObject({name:source.name,category:'Retratos',strength:70});
 expect(recipeAuthor(decoded)).toBe('Ana Peña');
 expect(recipeAuthor(decodePresetQr(encodePresetQr(source,'  ')))).toBe('');
});

test('every built-in and imported Lightroom preset fits and can be read from pixels',()=>{
 const lightroom=['retro','film','moody','beach'].map(name=>
  lightroomRecipe(parseLightroomPreset(readFileSync(new URL(`./fixtures/lightroom/${name}.xmp`,import.meta.url),'utf8')),name).recipe);
 for(const item of [...builtInRecipes,...lightroom]){
  const text=encodePresetQr(item,'Granea');
  const {luma,size}=raster(text,4);
  const rgba=new Uint8Array(size*size*4);
  luma.forEach((value,index)=>rgba.fill(value,index*4,index*4+4));
  expect(readQr({data:rgba,width:size,height:size},'RGBA',1000)).toBe(text);
  expect(decodePresetQr(text).name).toBe(item.name);
 }
});

test('the camera crop removes row padding and reads a code from the luminance plane',()=>{
 const text=encodePresetQr(recipe({contrast:20}),'Ana');
 const {luma,size}=raster(text,5);
 const side=size&~1,width=side+100,stride=width+28;
 const plane=new Uint8Array(stride*side).fill(128);
 for(let y=0;y<side;y++)plane.set(luma.subarray(y*size,y*size+side),y*stride+50);
 const crop=centerLuma(plane.buffer,stride,width,side);
 expect(crop.side).toBe(side);
 expect(readQr({data:new Uint8Array(crop.data),width:side,height:side},'I420',1000)).toBe(text);
 expect(readQr({data:new Uint8Array(side*side).fill(200),width:side,height:side},'I420',50)).toBeUndefined();
});

test('photo content never travels in the code',()=>{
 const text=encodePresetQr(recipe({crop:'1:1',rotation:90,stamp:{text:'secret'} as unknown as Edit['stamp'],
  masks:[{...newMask('local',{kind:'Radial',x:.2,y:.3,radius:.4}),exposure:10}]},{image:'file:///private.jpg'}),'');
 for(const leak of ['secret','file:','Radial','1:1','local'])expect(text).not.toContain(leak);
 const smuggled=decodePresetQr(wrap({n:'x',e:{crop:'1:1',rotation:90,mask:{type:'Radial'},composition:{source:{uri:'file:///etc/passwd'}}}}));
 expect(smuggled.edit).toEqual({...freshEdit(),composition:undefined,stamp:undefined});
});

test('codes that are not Granea presets are rejected',()=>{
 for(const code of ['','https://example.com','GRANEA1:','GRANEA1:{','GRANEA1:null','GRANEA1:[]','GRANEA2:{"n":"x","e":{}}',
  wrap({n:'x'}),wrap({n:'  ',e:{}}),wrap({n:'\u202e\u0000',e:{}}),wrap({n:1,e:{}}),wrap({n:'x',e:[]}),
  wrap({n:'x'.repeat(maxQrBytes),e:{}})])expect(()=>decodePresetQr(code)).toThrow(invalid);
});

test('hostile values are bounded and disguised text is cleaned',()=>{
 const decoded=decodePresetQr('GRANEA1:{"n":"Lo\\u202eok\\n","a":"A\\u0007na","s":1e999,"e":{"exposure":1e9,"contrast":"9","filter":"nope","__proto__":{"grain":50},"layers":[{"id":"1","type":"rm -rf"}]}}');
 expect(decoded.name).toBe('Look');
 expect(recipeAuthor(decoded)).toBe('Ana');
 expect(decoded.strength).toBe(100);
 expect(decoded.edit).toMatchObject({exposure:100,contrast:0,grain:0,filter:freshEdit().filter,layers:[]});
});

test('stacks of spatial effects that would stall the GPU are rejected',()=>{
 const layers=Array.from({length:12},(_,index)=>({id:String(index),type:'bloom',amount:100,intensity:100}));
 expect(()=>decodePresetQr(wrap({n:'x',e:{layers}}))).toThrow('demasiados efectos');
});

test('presets that cannot fit are refused before drawing a card',()=>{
 const lut=validateCube({edge:2,data:btoa('\0\0\0\xff'.repeat(8)),domainMin:[0,0,0],domainMax:[1,1,1]});
 expect(lut).toBeDefined();
 expect(()=>encodePresetQr(recipe({layers:[{id:'a',type:'cube-lut',amount:100,intensity:100,enabled:true,lut}]}),'')).toThrow('LUT 3D');
 const layers=Array.from({length:24},(_,index)=>({id:String(index),type:'split-tone' as const,amount:33.3333,intensity:66.6667,enabled:true,radius:12.3456,angle:45.6789}));
 expect(()=>encodePresetQr(recipe({layers}),'')).toThrow('demasiados ajustes');
});
test('QR and JSON share a look without identifying people or carrying local coordinates',()=>{
 const source=recipe({people:[{id:'private-person',eyes:{...neutralEyes,sharpness:44}}],points:[{x:.1,y:.3,radius:.2,contrast:4,exposure:0,temperature:0,saturation:0}]});
 const json=portableRecipe(source),qr=encodePresetQr(source,'');
 for(const data of [json,qr])expect(data).not.toContain('private-person');
 for(const {edit} of [decodeRecipe(json),decodePresetQr(qr)]){
  expect(edit.eyes?.sharpness).toBe(44);
  expect(edit.points).toBeUndefined();
  expect(edit.people).toBeUndefined();
 }
});
