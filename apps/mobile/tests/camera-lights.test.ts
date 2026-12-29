import assert from 'node:assert/strict';
import path from 'node:path';
import {expect,mock,setDefaultTimeout,spyOn,test} from 'bun:test';
import {paint,pixels,renderPhoto} from './fixtures/photo-render';
import {Skia} from './fixtures/retouch-skia';
import {cameraEdit,cameras,makeNegative,type CameraLook} from '../src/camera/analog-camera';
import {findLight,followedPlace,lightGrid,moveLight,newLightTrack,noteRead} from '../src/camera/find-light';
import {stocks} from '../src/camera/film';
import {decodeViewfinderLook} from '../src/camera/shot-layers';
import {lightKinds,type CameraLight,type LightKind} from '../src/camera/viewfinder-look';
import {freshEdit,type Photo} from '../src/editor/model';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
import {lightId,lightPlacement} from '../src/layers/layer-lights';
import {specializeLayerShader} from '../src/layers/layer-shader';
import {layerUniforms,pointEffects,type EffectId,type EffectLayer} from '../src/layers/layers';

const layer=(type:EffectId,amount:number,extra:Partial<EffectLayer>={}):EffectLayer=>({id:type,type,amount,intensity:100,enabled:true,...extra});
const flat=(value:number,width=8,height=8)=>paint(width,height,()=>[value,value,value]);
const channel=(data:Uint8Array,index=0)=>Array.from({length:data.length/4},(_,i)=>data[i*4+index]!);
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
const spread=(values:number[])=>{const m=mean(values);return Math.sqrt(mean(values.map(v=>(v-m)**2)));};
/** Part of a 1200 px photo, where every crystal is larger than a pixel. */
const grey=(value:number,layers:EffectLayer[])=>channel(renderPhoto(flat(value),{layers},1200,1200,{window:{x:300,y:500,width:120,height:120}}).data);

// Software rendering is slow on a busy machine.
setDefaultTimeout(60_000);

test('organic grain is strongest in midtones, faint near black and white, and keeps the mean',()=>{
 const grain=[layer('organic-grain',60)];
 const [black,shadow,middle,light,white]=[2,26,128,230,253].map(value=>grey(value,grain));
 const plain=(value:number)=>mean(grey(value,[]));
 assert.ok(spread(middle!)>6,`grain is barely visible: ${spread(middle!)}`);
 assert.ok(spread(shadow!)<spread(middle!)*.4&&spread(light!)<spread(middle!)*.4,`${spread(shadow!)} ${spread(light!)}`);
 assert.ok(spread(black!)<.6&&spread(white!)<.6,`${spread(black!)} ${spread(white!)}`);
 for(const [value,result] of [[26,shadow!],[128,middle!],[230,light!]] as const)assert.ok(Math.abs(mean(result)-plain(value))<.7,`mean of ${value} moved to ${mean(result)}`);
});

test('organic grain has round crystals in wide and tall photos and grows with its size control',()=>{
 /** Correlation between neighbours a few pixels apart, along and across the photo. */
 function neighbours(width:number,height:number,radius?:number){
  const window={x:Math.floor(width/3),y:Math.floor(height/3),width:128,height:128};
  const values=channel(renderPhoto(flat(128),{layers:[layer('organic-grain',80,{radius})]},width,height,{window}).data);
  const m=mean(values),variance=spread(values)**2;
  const along=(step:number)=>{
   const pairs:number[]=[];
   for(let y=0;y<124;y++)for(let x=0;x<124;x++)pairs.push((values[y*128+x]!-m)*(values[y*128+x+step]!-m));
   return mean(pairs)/variance;
  };
  return {across:along(2),down:along(256)};
 }
 for(const [width,height] of [[3200,1200],[1200,3200]] as const){
  const {across,down}=neighbours(width,height);
  assert.ok(Math.abs(across-down)<.13,`crystals are stretched at ${width}x${height}: ${across} ${down}`);
 }
 assert.ok(neighbours(1600,1600,100).across>neighbours(1600,1600,1).across+.3);
});

// Copied from the released shader. Saved photos hold these two effects.
const released=(kind:number)=>`
uniform shader composed;
uniform float2 layerSize;
uniform float2 value;
float hashCell(float2 cell){return fract(sin(dot(cell,float2(12.9898,78.233)))*43758.5453);}
half4 main(float2 p){
 float3 c=composed.eval(p).rgb;
 float2 uv=p/layerSize;
 float amount=value.x;
 float3 next;
 ${kind===11?`float2 cell = floor(uv*mix(1600.,240.,value.y));
 float noise = hashCell(cell)-.5;
 next = c+noise*amount*.28;`:`float leak = exp(-uv.x*7.)*exp(-abs(uv.y-.35)*2.4)*amount;
 next = 1.-(1.-c)*(1.-leak*float3(1.,.43,.13));`}
 return half4(clamp(next,0.,1.),1.);
}`;

test('the grain and the light leak of saved photos keep every pixel',()=>{
 const width=90,height=120;
 const photo=paint(width,height,(u,v)=>[u*255,v*255,120]);
 const draw=(source:string,uniforms:number[])=>{
  const surface=Skia.Surface.Make(width,height)!,brush=Skia.Paint();
  brush.setShader(Skia.RuntimeEffect.Make(source)!.makeShaderWithChildren(uniforms,[photo.makeShaderOptions(0,0,0,0)]));
  surface.getCanvas().drawRect(Skia.XYWHRect(0,0,width,height),brush);
  surface.flush();
  return pixels(surface.makeImageSnapshot());
 };
 for(const [type,kind] of [['grain',11],['light-leak',23]] as const){
  assert.equal(pointEffects[kind-1]?.id,type);
  const values=layerUniforms([layer(type,70)],width,height);
  assert.deepEqual(draw(specializeLayerShader([kind]),[...values.operations,...values.layerSize]),draw(released(kind),[width,height,.7,.3]));
 }
});

test('every light brightens the photo smoothly, moves with its variant and does nothing at zero',()=>{
 const dark=()=>flat(40);
 const draw=(kind:LightKind,amount:number,variant=0)=>renderPhoto(dark(),{layers:[layer(lightId(kind),amount,{variant})]},60,45).data;
 const bare=renderPhoto(dark(),{},60,45).data;
 for(const kind of lightKinds){
  const lit=draw(kind,100);
  assert.deepEqual(draw(kind,0),bare,kind);
  assert.ok(lit.every((value,i)=>value>=bare[i]!-1),kind+' darkens the photo');
  assert.ok(mean(channel(lit))>mean(channel(bare))+4,kind+' is barely visible');
  assert.equal(new Set([0,1,2,3].map(variant=>draw(kind,100,variant).join())).size,4,kind+' ignores its variant');
  assert.deepEqual(draw(kind,100,5),draw(kind,100,1));
  // A hard edge would jump between two neighbours of a flat photo.
  const large=renderPhoto(dark(),{layers:[layer(lightId(kind),100)]},240,180).data;
  let jump=0;
  for(let y=1;y<180;y++)for(let x=1;x<240;x++)for(const c of [0,1,2]){
   const i=(y*240+x)*4+c;
   jump=Math.max(jump,Math.abs(large[i]!-large[i-4]!),Math.abs(large[i]!-large[i-960]!));
  }
  assert.ok(jump<=20,`${kind} has an edge of ${jump} levels`);
 }
},60_000);

/** Square RGBA copy of a scene, as the viewfinder and the import read it. */
function scene(...lamps:{x:number;y:number;radius:number;level?:number}[]){
 const bytes=new Uint8Array(lightGrid*lightGrid*4).fill(255);
 for(let y=0;y<lightGrid;y++)for(let x=0;x<lightGrid;x++){
  let level=60;
  for(const lamp of lamps)if(Math.hypot((x+.5)/lightGrid-lamp.x,(y+.5)/lightGrid-lamp.y)<lamp.radius)level=Math.max(level,lamp.level??250);
  bytes.fill(level,(y*lightGrid+x)*4,(y*lightGrid+x)*4+3);
 }
 return bytes;
}

test('the light is found where the scene is brightest and only when it stands out',()=>{
 for(const [x,y] of [[.2,.3],[.85,.15],[.5,.8]] as const){
  const found=findLight(scene({x,y,radius:.1}),lightGrid);
  assert.ok(Math.hypot(found.x-x,found.y-y)<.04,`looked at ${found.x},${found.y} for ${x},${y}`);
  assert.equal(found.clarity,1);
 }
 assert.equal(findLight(scene(),lightGrid).clarity,0);
 assert.equal(findLight(scene({x:.3,y:.3,radius:.1,level:80}),lightGrid).clarity,0);
 assert.equal(findLight(new Uint8Array(lightGrid*lightGrid*4).fill(255),lightGrid).clarity,0);
 // The larger of two lights wins over a point between them.
 const two=findLight(scene({x:.2,y:.5,radius:.14},{x:.85,y:.5,radius:.06}),lightGrid);
 assert.ok(two.x<.35,`stopped between two lights at ${two.x}`);
 const fixed={x:.1,y:.2};
 assert.deepEqual(followedPlace(fixed,{x:.9,y:.9,clarity:0}),fixed);
 assert.ok(followedPlace(fixed,{x:.9,y:.8,clarity:1}).x>.6);
});

test('varying a light moves it even when the scene has a clear light',()=>{
 for(const kind of lightKinds)for(let variant=0;variant<4;variant++){
  const [a,b]=[variant,variant+1].map(item=>followedPlace(lightPlacement(kind,item),{x:.5,y:.9,clarity:1}));
  const moved=Math.hypot(a!.x-b!.x,a!.y-b!.y);
  assert.ok(moved>.12,`${kind} ${variant} moved ${moved}`);
 }
});

test('the shown light glides, waits longer after slow or failed reads, and returns to its place',()=>{
 const track=newLightTrack();
 noteRead(track,{x:.2,y:.2,clarity:1},0,2);
 moveLight(track,2);
 assert.deepEqual([track.x,track.clarity],[.2,1]);
 assert.equal(track.readAt,162);
 noteRead(track,{x:.8,y:.2,clarity:1},200,240);
 assert.equal(track.readAt,1040);
 let last=track.x;
 for(let now=35;now<1500;now+=33){
  moveLight(track,now);
  assert.ok(track.x>=last&&track.x-last<.1,`jumped from ${last} to ${track.x}`);
  last=track.x;
 }
 assert.ok(Math.abs(track.x-.8)<.01);
 noteRead(track,undefined,1500,1501);
 assert.ok(track.readAt>=3000);
 for(let now=1510;now<3500;now+=33)moveLight(track,now);
 assert.ok(track.clarity<.01);
 for(let i=0;i<9;i++)noteRead(track,undefined,4000,4000);
 assert.equal(track.readAt,34_000);
});

test('the grain of the look replaces the grain of camera and film, and the light goes first',()=>{
 const base={seed:7,exposure:0,temperature:0} as const;
 for(const {id:profile} of cameras)for(const film of stocks){
  const types=(look:Partial<CameraLook>)=>cameraEdit({profile,film,...base,...look}).layers!;
  assert.ok(types({}).every(item=>item.type!=='grain'));
  assert.equal(types({grain:0}).some(item=>item.type==='organic-grain'),false);
  const chosen=types({grain:64,fish:true,light:{kind:'prism',amount:30,variant:2}});
  assert.deepEqual(chosen.filter(item=>item.type==='organic-grain').map(item=>item.amount),[64]);
  assert.deepEqual([chosen[0]!.type,chosen[0]!.amount,chosen[0]!.variant],['light-prism',30,2]);
  assert.equal(chosen.at(-1)!.type,'fisheye');
  assert.equal(new Set(chosen.map(item=>item.id)).size,chosen.length);
 }
 expect(decodeViewfinderLook({grain:400,light:{kind:'prism',amount:-4,variant:2.7,x:.4,y:7}})).toEqual({grain:100,light:{kind:'prism',amount:0,variant:2}});
 expect(decodeViewfinderLook({grain:'x',light:{kind:'laser',amount:4,variant:1}})).toEqual({});
});

// The camera view draws with the real turn, mirror and surface code of the package.
const root=path.join(import.meta.dir,'../node_modules/react-native-vision-camera-skia/src/');
let frameImage=flat(0);
let reads=0,broken=false;
await mock.module('react-native',()=>({Platform:{OS:'android'}}));
await mock.module(root+'SurfacesCache.ts',()=>({getSurface:(width:number,height:number)=>{
 if(width===lightGrid){reads++;if(broken)throw new Error('no GPU');}
 return Skia.Surface.Make(width,height);
}}));
await mock.module('expo-file-system',()=>({File:class{exists=true;}}));
const {renderToTexture}=await import(root+'render.ts') as {renderToTexture:(frame:unknown,draw:(state:unknown)=>void)=>typeof frameImage};
const {createLiveFrameRenderer}=await import('../src/camera/live-camera-renderer');
const {placeLight}=await import('../src/camera/capture-light');
Skia.Image.MakeImageFromNativeBuffer=()=>frameImage;
Object.assign(Skia.Data,{fromURI:async(uri:string)=>Skia.Data.fromBytes(new Uint8Array(await Bun.file(uri).arrayBuffer()))});

/** The upright picture, laid out the way a phone delivers it. */
const layouts=[
 {orientation:'up',isMirrored:false,size:[320,240],from:(u:number,v:number)=>[u,v]},
 {orientation:'left',isMirrored:false,size:[320,240],from:(u:number,v:number)=>[1-v,u]},
 {orientation:'right',isMirrored:true,size:[320,240],from:(u:number,v:number)=>[1-v,1-u]},
] as const;
const lamp=(u:number,v:number,aspect:number)=>{
 const near=Math.exp(-(((u-.72)*aspect)**2+(v-.38)**2)/.006);
 return [50+u*30+near*170,50+v*30+near*170,60+near*150];
};

test('the photo shows the light where the viewfinder had it, however the phone lays out its frames',async()=>{
 const look:CameraLook={profile:'field',seed:50,exposure:0,temperature:0,grain:0,crop:'1:1',light:{kind:'orange-glow',amount:80,variant:0}};
 for(const {orientation,isMirrored,size:[width,height],from} of layouts){
  const turned=orientation!=='up';
  const shown=turned?{width:height,height:width}:{width,height};
  const aspect=shown.width/shown.height;
  frameImage=paint(width,height,(u,v)=>{const [x,y]=from(u,v);return lamp(x!,y!,aspect);});
  Reflect.deleteProperty(globalThis,'graneaLight');
  Reflect.deleteProperty(globalThis,'graneaLiveEffects');
  let live=frameImage;
  const frame={orientation,isMirrored,width,height,getNativeBuffer:()=>({pointer:0n,release(){}}),dispose(){}};
  createLiveFrameRenderer(cameraEdit(look))!(frame as never,draw=>{live=renderToTexture(frame,draw as never);});
  const upright=paint(shown.width,shown.height,(u,v)=>lamp(u,v,aspect));
  const uri=path.join(process.env.TMPDIR??'/tmp',`granea-light-${process.pid}-${orientation}.png`);
  await Bun.write(uri,upright.encodeToBytes());
  const light:CameraLight=await placeLight({preview:uri} as Photo,look,look.light!);
  await Bun.file(uri).delete();
  assert.ok(light.x!==undefined&&light.y!==undefined,'no light was found');
  const side=Math.min(shown.width,shown.height);
  const saved=renderPhoto(upright,cameraEdit({...look,light}),side,side).data;
  const all=pixels(live),left=(shown.width-side)/2,top=(shown.height-side)/2;
  let worst=0;
  for(let y=4;y<side-4;y+=3)for(let x=4;x<side-4;x+=3)for(const c of [0,1,2])
   worst=Math.max(worst,Math.abs(all[((y+top)*shown.width+x+left)*4+c]!-saved[(y*side+x)*4+c]!));
  assert.ok(worst<=8,`the ${orientation} viewfinder and its photo differ by ${worst} levels`);
 }
},60_000);

test('a viewfinder that cannot read pixels keeps the light in its fixed place and stops asking',()=>{
 const look:CameraLook={profile:'field',seed:50,exposure:0,temperature:0,crop:'4:3',grain:0,light:{kind:'warm-veil',amount:80,variant:1}};
 const frame={orientation:'up',isMirrored:false,width:160,height:120,getNativeBuffer:()=>({pointer:0n,release(){}}),dispose(){}};
 const draw=(value:CameraLook)=>{
  let live=frameImage=paint(160,120,(u,v)=>lamp(u,v,4/3));
  createLiveFrameRenderer(cameraEdit(value))!(frame as never,render=>{live=renderToTexture(frame,render as never);});
  return pixels(live);
 };
 Reflect.deleteProperty(globalThis,'graneaLight');
 broken=true;reads=0;
 // A failed read is tried again later, which a slow machine would reach between two frames.
 const clock=spyOn(performance,'now').mockReturnValue(performance.now());
 try{
  const {x,y}=lightPlacement('warm-veil',1);
  assert.deepEqual(draw(look),draw({...look,light:{...look.light!,x,y}}));
  draw(look);
  assert.equal(reads,1);
 }finally{clock.mockRestore();broken=false;}
 // Cameras without a light never read the frame.
 draw({...look,light:undefined});
 assert.equal(reads,1);
});

test('a capture keeps its light and grain so the darkroom can repeat it',()=>{
 const photo:Photo={id:'a',uri:'a',preview:'p',name:'a',width:40,height:30,created:0,favorite:false,edit:freshEdit(),history:[]};
 const shot=makeNegative(photo,{profile:'silver',exposure:0,temperature:0,seed:3,vary:true,grain:12,light:{kind:'edge-leak',amount:44,variant:1,x:.3,y:.6}});
 assert.deepEqual(shot.cameraLook?.light,{kind:'edge-leak',amount:44,variant:1,x:.3,y:.6});
 assert.equal(shot.cameraLook?.grain,12);
 const [light]=shot.edit.layers!;
 assert.deepEqual([light!.type,light!.amount,light!.x,light!.y],['light-edge-leak',44,.3,.6]);
});

// `library-codec.test.ts` is at the file size limit.
test('version 14 libraries keep their grain and version 15 keeps the place of a light',()=>{
 const load=(version:number,layers:EffectLayer[],look={})=>decodeLibrary(JSON.stringify({...blank,version,photos:[{
  id:'a',uri:'a.jpg',preview:'p.jpg',name:'a',width:40,height:30,created:0,edit:{...freshEdit(),layers},cameraLook:{profile:'field',seed:1,exposure:0,temperature:0,...look},
 }]}),'file:///documents/');
 const old=[layer('grain',20),layer('light-leak',35)];
 const before=load(14,old);
 assert.equal(before.dropped,0);
 assert.deepEqual(before.library.photos[0]!.edit.layers,old);
 assert.deepEqual(before.library.photos[0]!.cameraLook,{profile:'field',seed:1,exposure:0,temperature:0});
 const spot={variant:1,x:.2,y:.9},light={kind:'prism',amount:40,...spot};
 const lit=load(15,[layer('light-prism',40,spot),layer('light-warm-veil',40,{variant:-1,x:.5}),layer('light-edge-leak',40,{variant:2,x:3,y:.5})],{grain:0,light});
 const [saved]=decodeLibrary(encodeLibrary(lit.library),'file:///documents/').library.photos;
 assert.deepEqual(saved!.edit.layers,[layer('light-prism',40,spot),layer('light-warm-veil',40),layer('light-edge-leak',40,{variant:2})]);
 assert.deepEqual([saved!.cameraLook?.grain,saved!.cameraLook?.light],[0,light]);
});

test('the effect strip renders on live frames and captures with the same colors',async()=>{
 const {initialEffect,effectNames}=await import('../src/camera/camera-effect');
 const width=128,height=96;
 const frame={orientation:'up',isMirrored:false,width,height,getNativeBuffer:()=>({pointer:0n,release(){}}),dispose(){}};
 for(const name of effectNames){
  if(name==='Luces')continue; // The scene-dependent position is covered separately.
  frameImage=paint(width,height,(u,v)=>lamp(u,v,4/3));
  const edit=cameraEdit({profile:'field',seed:50,exposure:0,temperature:0,crop:'4:3',effect:initialEffect(name)});
  let live=frameImage;
  createLiveFrameRenderer(edit)!(frame as never,draw=>{live=renderToTexture(frame,draw as never);});
  const saved=renderPhoto(paint(width,height,(u,v)=>lamp(u,v,4/3)),edit,width,height).data;
  const actual=pixels(live);
  const mean=actual.reduce((sum,v,i)=>sum+Math.abs(v-saved[i]!),0)/actual.length;
  assert.ok(mean<3,name+' live and saved colors differ by '+mean);
  if(name==='Ojo de pez')assert.ok(actual[0]!<20&&actual[(width*48+64)*4]!>30);
 }
});
