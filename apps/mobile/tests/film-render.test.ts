import assert from 'node:assert/strict';
import path from 'node:path';
import {mock,setDefaultTimeout,test} from 'bun:test';
import {paint,pixels,renderPhoto} from './fixtures/photo-render';
import {Skia} from './fixtures/retouch-skia';
import {cameraEdit,type CameraLook} from '../src/camera/analog-camera';
import type {FilmId} from '../src/film/stocks';
import {halationWeights,mapSide} from '../src/film/halation';
import {photoArea,photoShare} from '../src/frames/film-geometry';
import {filmTable,filmTableEdge} from '../src/film/film-table';
import type {EffectLayer} from '../src/layers/layers';
import {spatialShaderSource} from '../src/render/spatial-effects';

// `image-quality.test.ts` is at the file size limit, so the film and its glow are compared here.
setDefaultTimeout(240_000);
const glow=(values:Partial<EffectLayer>={}):EffectLayer=>({id:'glow',type:'film-halation',amount:60,intensity:100,enabled:true,...values});
const stock=(film:FilmId,values:Partial<EffectLayer>={}):EffectLayer=>({id:'film',type:'film-stock',amount:0,intensity:100,enabled:true,film,...values});

type Lamp={u:number;v:number;radius:number};
const lamps:Lamp[]=[{u:.3,v:.4,radius:.05},{u:.62,v:.7,radius:.012},{u:.8,v:.25,radius:.02}];
/** A dark scene with lamps whose edges cover part of a pixel, so it is the same picture at any size. */
function night(width:number,height:number,list=lamps){
 const short=Math.min(width,height);
 return paint(width,height,(u,v)=>{
  let level=0;
  for(const lamp of list)level=Math.max(level,Math.min(1,Math.max(0,(lamp.radius-Math.hypot((u-lamp.u)*width,(v-lamp.v)*height)/short)*short+.5)));
  return [22+u*20+level*(233-u*20),24+level*228,34+level*216];
 });
}
/** Averages blocks of an export, so it can be compared with its preview. */
function reduce(data:Uint8Array,width:number,height:number,factor:number){
 const result=new Float64Array(width*height*4);
 for(let y=0;y<height*factor;y++)for(let x=0;x<width*factor;x++)for(let c=0;c<4;c++)
  result[(Math.floor(y/factor)*width+Math.floor(x/factor))*4+c]!+=data[(y*width*factor+x)*4+c]!/factor**2;
 return result;
}
const at=(data:ArrayLike<number>,width:number,x:number,y:number)=>[0,1,2].map(c=>data[(Math.round(y)*width+Math.round(x))*4+c]!);

// This preview is far smaller than the one of the app, and its lamps are a few pixels wide, so part of the gap is lost detail.
test('the film glow looks the same in a preview and in 3× and 4× exports',()=>{
 const width=320,height=240;
 const preview=night(width,height),plain=renderPhoto(preview,{}).data;
 for(const [settings,factor] of [[{},4],[{radius:80,threshold:50},3]] as const){
  const small=renderPhoto(preview,{layers:[glow(settings)]}).data;
  const large=reduce(renderPhoto(night(width*factor,height*factor),{layers:[glow(settings)]}).data,width,height,factor);
  let effect=0,difference=0,worst=0;
  // A pixel that a lamp covers in part has no equal in the export, so the edges of the lamps stay out.
  const edge=(i:number)=>[4,-4,width*4,-width*4].some(step=>Math.abs(plain[i]!-(plain[i+step]??plain[i]!))>8);
  for(let i=0;i<small.length;i++){
   if(edge(i))continue;
   const gap=Math.abs(small[i]!-large[i]!);
   effect+=Math.abs(small[i]!-plain[i]!);
   difference+=gap;worst=Math.max(worst,gap);
  }
  assert.ok(effect/small.length>.2,'the glow is not visible');
  assert.ok(difference<effect*.15&&worst<=24,`${JSON.stringify(settings)} at ${factor}× differs by ${difference/effect} and ${worst} levels`);
 }
});

test('the tiles of an export meet without a seam',()=>{
 const width=300,height=220,photo=night(width,height),edit={layers:[glow(),stock('Neón 800')]};
 const whole=renderPhoto(photo,edit).data;
 // The border crosses the largest lamp.
 for(const [x,y,w,h] of [[0,0,90,88],[90,0,210,88],[0,88,90,132],[90,88,210,132]] as const){
  const tile=renderPhoto(photo,edit,width,height,{window:{x,y,width:w,height:h}}).data;
  for(let row=0;row<h;row++)assert.deepEqual(tile.subarray(row*w*4,(row+1)*w*4),whole.subarray(((row+y)*width+x)*4,((row+y)*width+x+w)*4));
 }
});

test('a film border shrinks the glow together with its lamp and stays clean',()=>{
 const width=320,height=240,share=photoShare('film-135'),area=photoArea(share,width,height);
 const border:EffectLayer={id:'border',type:'film-135',amount:1,intensity:100,enabled:true};
 const bare=renderPhoto(night(width,height),{layers:[glow({amount:100})]}).data;
 const lit=renderPhoto(night(width,height),{layers:[glow({amount:100}),border]}).data,dark=renderPhoto(night(width,height),{layers:[border]}).data;
 let sum=0,count=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=(x+.5-area.x)/area.width,v=(y+.5-area.y)/area.height;
  if(u<-.01||v<-.01||u>1.01||v>1.01)assert.deepEqual(at(lit,width,x,y),at(dark,width,x,y));
  else if(u>.02&&v>.02&&u<.98&&v<.98){sum+=Math.abs(at(lit,width,x,y)[0]!-at(bare,width,Math.floor(u*width),Math.floor(v*height))[0]!);count++;}
 }
 assert.ok(sum/count<1.5,`the glow moves by ${sum/count}`);
});

test('the glow is round and smooth, warm outside the lamp, and leaves the lamp and white walls alone',()=>{
 const size=361,centre=180,photo=night(size,size,[{u:180.5/361,v:180.5/361,radius:.03}]);
 const plain=renderPhoto(photo,{}).data,lit=renderPhoto(photo,{layers:[glow({amount:100})]}).data;
 assert.deepEqual(at(lit,size,centre,centre),at(plain,size,centre,centre));
 let previous=Infinity;
 for(let radius=14;radius<34;radius+=2){
  const ring=Array.from({length:16},(_,i)=>i*Math.PI/8).map(angle=>{
   const x=Math.round(centre+Math.cos(angle)*radius),y=Math.round(centre+Math.sin(angle)*radius);
   return at(lit,size,x,y).map((value,c)=>value-at(plain,size,x,y)[c]!);
  });
  const reds=ring.map(color=>color[0]!),mean=reds.reduce((a,b)=>a+b,0)/reds.length;
  // A cross, a diamond or a square would raise some directions over the rest.
  assert.ok(Math.max(...reds)-Math.min(...reds)<=14,`radius ${radius} goes from ${Math.min(...reds)} to ${Math.max(...reds)}`);
  assert.ok(mean<=previous+.5,'the glow has a ring at '+radius);
  previous=mean;
  if(radius<24)for(const [r,g,b] of ring)assert.ok(r!>g!+3&&g!>=b!,`not red at ${radius}: ${r},${g},${b}`);
 }
 const wall=paint(60,40,()=>[236,234,230]);
 const [painted,original]=[renderPhoto(wall,{layers:[glow({amount:100})]}).data,renderPhoto(wall,{}).data];
 assert.ok(painted.every((value,i)=>Math.abs(value-original[i]!)<=1),'a white wall changes color');
});

test('the glow is neutral over a photo without color, and nothing at zero',()=>{
 const photo=night(160,120),mono:EffectLayer={id:'m',type:'monochrome',amount:100,intensity:100,enabled:true};
 const plain=renderPhoto(photo,{}).data,bare=renderPhoto(photo,{layers:[mono]}).data;
 const monochrome=renderPhoto(photo,{layers:[mono,glow()]}).data;
 for(const data of [monochrome,renderPhoto(photo,{layers:[stock('Ceniza 100'),glow()]}).data]){
  for(let i=0;i<data.length;i+=4)assert.ok(Math.abs(data[i]!-data[i+1]!)<=1&&Math.abs(data[i]!-data[i+2]!)<=1);
 }
 const sum=(data:ArrayLike<number>)=>Array.from(data).reduce((a,b)=>a+b,0);
 const color=sum(renderPhoto(photo,{layers:[glow()]}).data)-sum(plain),grey=sum(monochrome)-sum(bare);
 assert.ok(grey>0&&grey<color,`${grey} is not weaker than ${color}`);
 assert.deepEqual(renderPhoto(photo,{layers:[glow({amount:0})]}).data,plain);
});

test('the blur keeps the amount of light, and a larger glow shrinks the map instead of losing its shape',()=>{
 for(const radius of [1,30,100]){
  const weights=halationWeights(radius);
  for(const channel of [0,1]){
   const total=weights.reduce((sum,value,i)=>i%2===channel?sum+value*(i<2?1:2):sum,0);
   assert.ok(Math.abs(total-1)<1e-6);
  }
 }
 assert.deepEqual([mapSide(10),mapSide(30),mapSide(100)],[160,160,48]);
});

test('the glow of saved photos keeps its program',()=>{
 const digest=new Bun.CryptoHasher('sha256').update(spatialShaderSource('halation')).digest('hex');
 assert.equal(digest.slice(0,16),'595615818e54ebb1');
});

test('a film colors a photo like its table and fades with its intensity',()=>{
 const step=255/(filmTableEdge-1),cells=[[4,9,15],[20,12,3],[8,8,8],[0,17,24]] as const;
 const photo=paint(4,1,(_u,_v,x)=>cells[x]!.map(value=>Math.round(value*step)));
 const plain=pixels(photo);
 for(const film of ['Miel 200','Guacamaya 50','Vela 3200'] as const){
  const table=filmTable(film,1),full=renderPhoto(photo,{layers:[stock(film,{amount:1})]}).data,half=renderPhoto(photo,{layers:[stock(film,{amount:1,intensity:50})]}).data;
  cells.forEach(([r,g,b],x)=>{for(let c=0;c<3;c++){
   const expected=table[((b*filmTableEdge+g)*filmTableEdge+r)*4+c]!;
   assert.ok(Math.abs(full[x*4+c]!-expected)<=3,`${film} gives ${full[x*4+c]} for ${expected}`);
   assert.ok(Math.abs(half[x*4+c]!-(expected+plain[x*4+c]!)/2)<=3);
  }});
 }
});

// Another test file may leave effects that belong to its own copy of CanvasKit.
Reflect.deleteProperty(globalThis,'graneaLiveEffects');
Reflect.deleteProperty(globalThis,'graneaLight');
// The camera view draws with the real turn, mirror and surface code of the package.
const root=path.join(import.meta.dir,'../node_modules/react-native-vision-camera-skia/src/');
// Drawing a frame frees its picture.
let framePicture=()=>night(8,8),surfaces:string[]=[];
await mock.module('react-native',()=>({Platform:{OS:'android'}}));
await mock.module(root+'SurfacesCache.ts',()=>({getSurface:(width:number,height:number)=>{
 surfaces.push(width+'x'+height);
 return Skia.Surface.Make(width,height);
}}));
const {renderToTexture}=await import(root+'render.ts') as {renderToTexture:(frame:unknown,draw:(state:unknown)=>void)=>ReturnType<typeof night>};
const {createLiveFrameRenderer}=await import('../src/camera/live-camera-renderer');
type Renderer=NonNullable<ReturnType<typeof createLiveFrameRenderer>>;
const renderer=(look:CameraLook):Renderer=>createLiveFrameRenderer(cameraEdit(look))!;
function show(draw:Renderer,orientation='up',isMirrored=false){
 const picture=framePicture();
 let live=picture;
 Skia.Image.MakeImageFromNativeBuffer=()=>picture;
 const frame={orientation,isMirrored,width:picture.width(),height:picture.height(),getNativeBuffer:()=>({pointer:0n,release(){}}),dispose(){}};
 draw(frame as never,run=>{live=renderToTexture(frame,run as never);});
 return live;
}
const night800:CameraLook={profile:'field',film:'Neón 800',push:1,seed:50,exposure:0,temperature:0,grain:0,crop:'1:1'};
const runtime=globalThis as typeof globalThis&{graneaLiveEffects?:{programs:readonly string[];effects:({dispose():void}|null|undefined)[]}};

test('the viewfinder shows the film and its glow as the saved photo has them, also with a turned sensor',()=>{
 const inside:Lamp[]=[{u:.45,v:.4,radius:.05},{u:.6,v:.72,radius:.02}];
 for(const [orientation,isMirrored] of [['up',false],['left',false],['right',true]] as const){
  const turned=orientation!=='up',width=turned?240:320,height=turned?320:240,side=240;
  const upright=night(width,height,inside),source=pixels(upright);
  const from=(u:number,v:number)=>orientation==='up'?[u,v] as const:orientation==='left'?[1-v,u] as const:[1-v,1-u] as const;
  framePicture=()=>turned?paint(320,240,(u,v)=>{const [x,y]=from(u,v);return at(source,width,Math.floor(x*width),Math.floor(y*height));}):night(width,height,inside);
  const live=pixels(show(renderer(night800),orientation,isMirrored)),saved=renderPhoto(upright,cameraEdit(night800),side,side).data;
  const left=(width-side)/2,top=(height-side)/2;
  let worst=0,sum=0,count=0;
  for(let y=4;y<side-4;y+=2)for(let x=4;x<side-4;x+=2)for(let c=0;c<3;c++){
   const gap=Math.abs(live[((y+top)*width+x+left)*4+c]!-saved[(y*side+x)*4+c]!);
   worst=Math.max(worst,gap);sum+=gap;count++;
  }
  assert.ok(sum/count<1&&worst<=12,`the ${orientation} viewfinder differs by ${sum/count} on average and ${worst} at most`);
 }
});

test('the viewfinder and the saved photo agree with a glow inside a film border',()=>{
 const width=320,height=240,look:CameraLook={...night800,profile:'archive'},edit=cameraEdit(look);
 assert.ok(edit.layers?.some(layer=>layer.type==='film-135')&&edit.layers.some(layer=>layer.type==='film-halation'));
 framePicture=()=>night(width,height,[{u:.45,v:.4,radius:.05}]);
 const side=240,left=(width-side)/2,live=pixels(show(renderer(look))),saved=renderPhoto(framePicture(),edit,side,side).data;
 const area=photoArea(photoShare('film-135'),side,side);
 let sum=0,count=0;
 for(let y=Math.ceil(area.y)+4;y<area.y+area.height-4;y+=2)for(let x=Math.ceil(area.x)+4;x<area.x+area.width-4;x+=2)for(let c=0;c<3;c++){
  sum+=Math.abs(live[(y*width+x+left)*4+c]!-saved[(y*side+x)*4+c]!);count++;
 }
 assert.ok(sum/count<1.5,`differs by ${sum/count}`);
});

test('frames of one look compile and upload nothing, and a new look keeps what it shares',()=>{
 framePicture=()=>night(160,120);
 const {RuntimeEffect,Image}=Skia,make=RuntimeEffect.Make.bind(RuntimeEffect),upload=Image.MakeImage.bind(Image);
 let compiled=0,uploaded=0;
 Skia.RuntimeEffect.Make=source=>{compiled++;return make(source);};
 Skia.Image.MakeImage=(...values)=>{uploaded++;return upload(...values);};
 try{
  // The pictures that stand in for the camera must not count.
  const picture=framePicture;
  framePicture=()=>{const kept=uploaded,result=picture();uploaded=kept;return result;};
  const first=renderer({...night800,push:-1});
  assert.ok(uploaded<=1);
  show(first);
  const before=[compiled,uploaded],{effects}=runtime.graneaLiveEffects!;
  show(first);show(first);
  assert.deepEqual([compiled,uploaded],before);
  // Another film needs its own table and no other program.
  const second=renderer({...night800,film:'Ocaso 400',halation:80});
  show(second);
  assert.equal(compiled,before[0]);
  assert.equal(uploaded,before[1]!+1);
  assert.ok(runtime.graneaLiveEffects!.effects.every((effect,i)=>effect===effects[i]));
 }finally{Skia.RuntimeEffect.Make=make;Skia.Image.MakeImage=upload;}
});

test('a look without a film or glow draws no extra surface, and leaving a film frees its programs',()=>{
 framePicture=()=>night(160,120);
 show(renderer(night800));
 const {programs,effects}=runtime.graneaLiveEffects!;
 let freed=0;
 for(const effect of effects)if(effect){const dispose=effect.dispose.bind(effect);effect.dispose=()=>{freed++;dispose();};}
 surfaces=[];
 const plain:CameraLook={...night800,film:'Original',push:undefined};
 show(renderer(plain));
 const own=surfaces.length;
 surfaces=[];
 show(renderer(night800));
 assert.equal(surfaces.length-own,4);
 assert.ok(freed>=3,`freed ${freed} of ${programs.length}`);
 surfaces=[];
 show(renderer({...night800,film:'Piel 400'}));
 assert.equal(surfaces.length,own);
});
