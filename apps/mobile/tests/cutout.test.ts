import {expect,test} from 'bun:test';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';
import {addStroke,clearMarks,coverCrop,fitEdge,hasMarks,includes,maxPoints,noEdits,sideOf,togglePoint,undo,type Point} from '../src/cutout/cutout-model';
import {cutoutShaderSource,cutoutUniforms,defaultEdge,type Look} from '../src/cutout/cutout-shader';
import {signedDistance,type Raster} from '../src/cutout/mask-math';
import {maskEdge,segmentation} from '../src/cutout/segment';
import {hasTranslation} from '../src/i18n/copy.ts';
import {cutoutCopy} from '../src/i18n/cutout-copy';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const effect=CK.RuntimeEffect.Make(cutoutShaderSource,error=>{throw new Error(error);})!;
type Rgb=[number,number,number];

function raster(width:number,height:number,color:(x:number,y:number)=>Rgb):Raster{
 const pixels=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels.set([...color((x+.5)/width,(y+.5)/height),255],(y*width+x)*4);
 return {width,height,pixels};
}
function segment(photo:Raster,base:'subject'|'sky',points:Point[]=[]){
 const steps=segmentation(photo,base,points);
 for(;;){const step=steps.next();if(step.done)return step.value;}
}
const at=(photo:Raster,mask:Uint8Array,x:number,y:number)=>mask[Math.floor(y*photo.height)*photo.width+Math.floor(x*photo.width)]>128;
const info=(width:number,height:number)=>({width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});

function asset(name:string):Raster{
 const image=CK.MakeImageFromEncoded(readFileSync(path.join(import.meta.dir,'../assets',name+'.jpg')))!;
 const size=fitEdge(image.width(),image.height(),maskEdge);
 const surface=CK.MakeSurface(size.width,size.height)!;
 surface.getCanvas().drawImageRectOptions(image.makeCopyWithDefaultMipmaps(),CK.XYWHRect(0,0,image.width(),image.height()),CK.XYWHRect(0,0,size.width,size.height),CK.FilterMode.Linear,CK.MipmapMode.Linear);
 const pixels=surface.makeImageSnapshot().readPixels(0,0,info(size.width,size.height)) as Uint8Array;
 surface.delete();image.delete();
 return {...size,pixels};
}

const red:Rgb=[190,50,40],gray:Rgb=[120,125,130],blue:Rgb=[120,170,230],grass:Rgb=[60,95,40];
const disc=(cx:number,cy:number,r:number)=>(x:number,y:number)=>Math.hypot(x-cx,y-cy)<r;

test('finds a centered subject and nothing else',()=>{
 const inside=disc(.5,.5,.25),photo=raster(120,120,(x,y)=>inside(x,y)?red:gray);
 const result=segment(photo,'subject');
 let wrong=0;
 for(let y=.02;y<1;y+=.02)for(let x=.02;x<1;x+=.02)if(at(photo,result.mask,x,y)!==inside(x,y))wrong++;
 expect(wrong).toBeLessThan(25);
 expect(result.coverage).toBeCloseTo(Math.PI*.25**2,1);
 expect(result.doubtful).toBe(false);
});

test('a flat photo is reported as doubtful',()=>{
 expect(segment(raster(80,60,()=>gray),'subject').doubtful).toBe(true);
});

test('sky stops at the horizon and is empty when the top is not sky',()=>{
 const photo=raster(120,90,(_,y)=>y<.4?blue:grass);
 const result=segment(photo,'sky');
 expect(at(photo,result.mask,.5,.1)).toBe(true);
 expect(at(photo,result.mask,.5,.37)).toBe(true);
 expect(at(photo,result.mask,.5,.44)).toBe(false);
 expect(segment(raster(120,90,()=>grass),'sky')).toMatchObject({coverage:0,doubtful:true});
});

test('control points override the automatic result where they are placed',()=>{
 const center=disc(.5,.5,.2),corner=disc(.88,.12,.09);
 const photo=raster(120,120,(x,y)=>center(x,y)?red:corner(x,y)?blue:gray);
 expect(at(photo,segment(photo,'subject').mask,.88,.12)).toBe(false);
 const added=segment(photo,'subject',[{x:.88,y:.12,include:true}]);
 expect(at(photo,added.mask,.88,.12)).toBe(true);
 expect(at(photo,added.mask,.5,.5)).toBe(true);
 const removed=segment(photo,'subject',[{x:.5,y:.5,include:false},{x:.88,y:.12,include:true}]);
 expect(at(photo,removed.mask,.5,.5)).toBe(false);
 // The point wins even inside a single flat colour, and the last one wins where two overlap.
 const flat=raster(80,80,()=>gray);
 expect(at(flat,segment(flat,'subject',[{x:.3,y:.3,include:false},{x:.3,y:.3,include:true}]).mask,.3,.3)).toBe(true);
});

test('sample photos: subject and sky keep and drop the expected places',()=>{
 const portrait=asset('portrait'),subject=segment(portrait,'subject');
 expect(at(portrait,subject.mask,.62,.45)).toBe(true);
 expect(at(portrait,subject.mask,.05,.1)).toBe(false);
 const mountain=asset('mountain'),sky=segment(mountain,'sky');
 expect(at(mountain,sky.mask,.5,.1)).toBe(true);
 expect(at(mountain,sky.mask,.5,.8)).toBe(false);
 // The sea behind the person is selected at first; points on it must free it and keep the person.
 const person=asset('person'),points=[{x:.35,y:.45,include:false},{x:.75,y:.45,include:false},{x:.5,y:.6,include:true}];
 expect(segment(person,'subject').doubtful).toBe(true);
 const fixed=segment(person,'subject',points);
 expect(points.map(point=>at(person,fixed.mask,point.x,point.y))).toEqual([false,false,true]);
 expect(fixed.coverage).toBeLessThan(.2);
});

test('distance field is centered on the edge',()=>{
 const inside=Uint8Array.from({length:20},(_,i)=>Number(i%10>=5));
 expect(Array.from(signedDistance(inside,10).subarray(3,7))).toEqual([104,120,136,152]);
});

/** Renders the middle row over a transparent canvas, as one row of a large export tile, and returns straight-alpha pixels. */
function render(width:number,height:number,look:Partial<Look>={},brush?:Rgb){
 const inside=(x:number)=>x>.5;
 const grid={width:64,height:48};
 const guide=raster(grid.width,grid.height,x=>inside(x)?red:gray);
 const mask=signedDistance(Uint8Array.from({length:64*48},(_,i)=>Number(inside((i%64+.5)/64))),64);
 const photo=raster(width,height,x=>inside(x)?red:gray);
 const pixels=new Uint8Array(guide.pixels);
 mask.forEach((value,i)=>pixels.set([value,value,value],i*4));
 const image=(item:Raster)=>CK.MakeImage(info(item.width,item.height),item.pixels,item.width*4)!;
 const paintedPixels=new Uint8Array(4*4*4);
 if(brush)for(let i=0;i<16;i++)paintedPixels.set([...brush,255],i*4);
 const children=[photo,{...grid,pixels},guide,{width:4,height:4,pixels:paintedPixels}].map(item=>image(item).makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Nearest,CK.MipmapMode.None));
 const values:Record<string,number|number[]>=cutoutUniforms({target:'Sujeto',keep:true,edge:defaultEdge,overlay:false,...look},{width,height},grid,{width:4,height:4});
 const shader=effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,i)=>values[effect.getUniformName(i)]).flat(),children);
 const surface=CK.MakeSurface(width,1)!,paint=new CK.Paint();
 paint.setShader(shader);
 surface.getCanvas().clear(CK.TRANSPARENT);
 surface.getCanvas().translate(0,-Math.floor(height/2));
 surface.getCanvas().drawRect(CK.XYWHRect(0,0,width,height),paint);
 const output=surface.makeImageSnapshot().readPixels(0,0,info(width,1)) as Uint8Array;
 surface.delete();paint.delete();shader.delete();
 return (x:number)=>[...output.subarray(Math.floor(x*width)*4,Math.floor(x*width)*4+4)];
}

test('cutout is transparent outside and untouched inside',()=>{
 const pixel=render(320,240);
 expect(pixel(.1)[3]).toBe(0);
 expect(pixel(.9)).toEqual([...red,255]);
});

test('background and removal show the opposite side',()=>{
 for(const look of [{target:'Fondo',keep:true},{target:'Sujeto',keep:false}] as const){
  const pixel=render(320,240,look);
  expect(pixel(.1)).toEqual([...gray,255]);
  expect(pixel(.9)[3]).toBe(0);
 }
 expect(render(320,240,{target:'Fondo',keep:false})(.9)[3]).toBe(255);
});

test('the edge sits at the same place in preview and export, also when moved and softened',()=>{
 for(const edge of [defaultEdge,{shift:3,soft:4},{shift:-3,soft:2}]){
  const preview=render(320,240,{edge}),output=render(1600,1200,{edge});
  for(let x=.40625;x<.6;x+=.0125)expect(Math.abs(preview(x)[3]-output(x)[3])).toBeLessThan(26);
 }
 expect(render(320,240,{edge:{shift:3,soft:.5}})(.47)[3]).toBe(255);
 expect(render(320,240,{edge:{shift:-3,soft:.5}})(.53)[3]).toBe(0);
});

test('brush strokes win over the automatic mask on both sides',()=>{
 expect(render(320,240,{},[255,255,255])(.1)[3]).toBe(255);
 expect(render(320,240,{},[0,0,0])(.9)[3]).toBe(0);
 expect(render(320,240,{target:'Fondo'},[255,255,255])(.1)[3]).toBe(0);
 expect(render(320,240,{target:'Fondo'},[0,0,0])(.9)[3]).toBe(255);
});

test('marks undo per mask, toggle in place and stop at their limits',()=>{
 const reach={x:.05,y:.05},point={x:.2,y:.2,include:true};
 let edits=togglePoint(noEdits,'subject',point,reach);
 edits=addStroke(edits,'sky',{path:[.1,.1],size:.05,include:false});
 expect(hasMarks(edits)).toBe(true);
 expect(undo(edits,'sky').subject.current.points).toEqual([point]);
 expect(togglePoint(edits,'subject',{...point,x:.22},reach).subject.current.points).toEqual([]);
 const cleared=clearMarks(edits,'subject');
 expect(cleared.subject.current.points).toEqual([]);
 expect(undo(cleared,'subject').subject.current.points).toEqual([point]);
 let full=noEdits;
 for(let i=0;i<maxPoints+5;i++)full=togglePoint(full,'subject',{x:i/40,y:.5,include:true},{x:.01,y:.01});
 expect(full.subject.current.points).toHaveLength(maxPoints);
});

test('background marks mean the opposite for the subject mask',()=>{
 expect([includes('Fondo',true),includes('Sujeto',true),includes('Cielo',false)]).toEqual([false,true,false]);
 expect([sideOf('Fondo',true),sideOf('Fondo',false),sideOf('Cielo',false)]).toEqual([-1,1,-1]);
});

test('a replacement background fills the frame without stretching',()=>{
 expect(coverCrop(4000,3000,1080,1920)).toEqual({x:1156.25,y:0,width:1687.5,height:3000});
});

test('every message of the tool has an English translation',()=>{
 const directory=path.join(import.meta.dir,'../src/cutout');
 const missing=new Set<string>();
 for(const file of readdirSync(directory)){
  const source=readFileSync(path.join(directory,file),'utf8');
  const calls=[...source.matchAll(/\bt\(([^()]*?)\)|new Error\(([^()]*?)\)|(?:name:|kinds=|signs=|sides=|backdrops=|tabs=|targets=)([^}\]]*)/g)];
  for(const call of calls)for(const [,key] of (call[1]??call[2]??call[3]).matchAll(/(?<!=)'((?:[^'\\\n]|\\.)*)'/g)){
   if(/[A-Za-zÁ-ú]{2}/.test(key)&&key!=='Color'&&!Object.hasOwn(cutoutCopy,key)&&!hasTranslation(key))missing.add(file+': '+key);
  }
 }
 expect([...missing]).toEqual([]);
});

test('a smooth neutral wall above a contrasting floor is not a confident sky',()=>{
 expect(segment(raster(120,90,(_,y)=>y<.45?gray:grass),'sky').doubtful).toBe(true);
});
