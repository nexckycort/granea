import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import {neutralDevelop,toneNodes,type Develop} from '../src/develop';
import {calibrationMatrix,developPostSource,developPostUniforms,developPreSource,developPreUniforms,developStages,estimateAirlight,type PostFeatures,type PreFeatures} from '../src/developShader';
import {parseLightroomPreset} from '../src/lightroomFile';
import {lightroomRecipe} from '../src/lightroomPreset';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
type RGB=[number,number,number];
const solid=(rgb:RGB)=>CK.RuntimeEffect.Make(`half4 main(float2 p){return half4(${rgb.map(value=>(value/255).toFixed(5)).join(',')},1.);}`)!.makeShader([]);
const pack=(fx:NonNullable<ReturnType<typeof CK.RuntimeEffect.Make>>,values:Record<string,number[]>)=>{
 const packed=Array.from({length:fx.getUniformCount()},(_,index)=>{
  const value=values[fx.getUniformName(index)];
  assert.ok(value,`missing uniform ${fx.getUniformName(index)}`);
  return value;
 }).flat();
 assert.equal(packed.length,fx.getUniformFloatCount());
 assert.ok(packed.every(Number.isFinite));
 return packed;
};
const allPre:PreFeatures={calibration:true,sharpen:true,detail:true};
const allPost:PostFeatures={tone:true,hsl:true,mixer:true,grade:true,vignette:true,grain:true};
const subsets=<T extends Record<string,boolean>>(all:T)=>{
 const keys=Object.keys(all);
 return Array.from({length:2**keys.length},(_,mask)=>Object.fromEntries(keys.map((key,index)=>[key,!!(mask&1<<index)])) as T);
};

function draw(shader:ReturnType<typeof solid>,x=4,y=4,size=8){
 const surface=CK.MakeSurface(size,size)!;
 const paint=new CK.Paint();
 paint.setShader(shader);
 surface.getCanvas().drawRect(CK.XYWHRect(0,0,size,size),paint);
 surface.flush();
 const image=surface.makeImageSnapshot();
 const pixels=image.readPixels(x,y,{width:1,height:1,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB}) as Uint8Array;
 image.delete();paint.delete();surface.delete();
 return Array.from(pixels.slice(0,3)) as RGB;
}

function post(develop:Develop,input:RGB,features=developStages(develop,false).post,x=4,y=4){
 const fx=CK.RuntimeEffect.Make(developPostSource(features));
 assert.ok(fx);
 return draw(fx.makeShaderWithChildren(pack(fx,developPostUniforms(develop,features,8,8)),[solid(input)]),x,y);
}

function pre(develop:Develop,input:RGB,features=developStages(develop,false).pre,blurs:{soft?:RGB;wide?:RGB}={}){
 const fx=CK.RuntimeEffect.Make(developPreSource(features));
 assert.ok(fx);
 const children=[solid(input),...(features.detail?[solid(blurs.soft??input),solid(blurs.wide??input)]:[])];
 return draw(fx.makeShaderWithChildren(pack(fx,developPreUniforms(develop,features,1)),children));
}

const near=(actual:RGB,expected:RGB,tolerance=2)=>assert.ok(actual.every((value,index)=>Math.abs(value-expected[index])<=tolerance),`${actual.join()} ≉ ${expected.join()}`);
const identity=()=>Array.from({length:toneNodes},(_,index)=>index/(toneNodes-1));
const neutralAll=():Develop=>({...neutralDevelop(),tone:{master:identity(),r:identity(),g:identity(),b:identity()},hsl:Array(24).fill(0),
 grade:{shadow:[0,0,0],midtone:[0,0,0],highlight:[0,0,0],global:[0,0,0],blending:100,balance:0},
 calibration:{shadowTint:0,red:[0,0],green:[0,0],blue:[0,0]},sharpen:{amount:0,radius:1,detail:25,masking:0},
 vignette:{amount:0,midpoint:50,roundness:0,feather:50,highlights:0},grain:{amount:0,size:25,roughness:50}});

test('every develop shader variant compiles and receives all of its uniforms',()=>{
 for(const features of subsets(allPre))pre(neutralAll(),[100,140,180],features);
 for(const features of subsets(allPost))post({...neutralAll(),mixer:Array(8).fill(0)},[100,140,180],features);
});

test('neutral develop settings preserve the photo',()=>{
 near(pre(neutralAll(),[100,140,180],allPre),[100,140,180]);
 near(post(neutralAll(),[100,140,180],{...allPost,mixer:false}),[100,140,180]);
});

test('tone curves, grading, vignette and grain move pixels the expected way',()=>{
 const lifted=identity().map(value=>.2+value*.8);
 assert.ok(post({...neutralDevelop(),tone:{master:identity(),r:lifted,g:lifted,b:lifted}},[10,10,10])[0]>40);
 // The master curve keeps hue: the middle channel stays in proportion between the brightest and darkest.
 const [r,g,b]=post({...neutralDevelop(),tone:{master:identity().map(value=>Math.sqrt(value)),r:identity(),g:identity(),b:identity()}},[200,100,40]);
 assert.ok(r>200&&b>40&&Math.abs((g-b)/(r-b)-60/160)<.03,`${r},${g},${b}`);
 const warm={...neutralDevelop(),grade:{shadow:[0,0,0] as [number,number,number],midtone:[0,0,0] as [number,number,number],highlight:[60,80,0] as [number,number,number],global:[0,0,0] as [number,number,number],blending:50,balance:0}};
 const bright=post(warm,[200,200,200]);
 assert.ok(bright[0]>bright[2]+10&&bright[1]>bright[2]+10);
 near(post(warm,[8,8,8]),[8,8,8],3);
 const dark={...neutralDevelop(),vignette:{amount:-100,midpoint:0,roundness:0,feather:0,highlights:0}};
 assert.ok(post(dark,[150,150,150],undefined,0,0)[0]<post(dark,[150,150,150],undefined,4,4)[0]-20);
 const grainy={...neutralDevelop(),grain:{amount:100,size:0,roughness:100}};
 const samples=[0,1,2,3,4,5,6,7].map(x=>post(grainy,[128,128,128],undefined,x,3)[0]);
 assert.ok(new Set(samples).size>2);
 const mono={...neutralDevelop(),mixer:[0,0,0,0,0,-100,0,0]};
 const blue=post(mono,[40,80,220]);
 assert.ok(blue[0]===blue[1]&&blue[1]===blue[2]);
 assert.ok(blue[0]<post({...mono,mixer:Array(8).fill(0)},[40,80,220])[0]);
});

test('HSL changes saturated colours and leaves near-neutral pixels in place',()=>{
 const hsl=Array(24).fill(0);
 hsl[5*3+2]=-100;
 hsl[5*3+1]=-50;
 const develop={...neutralDevelop(),hsl};
 const blue=post(develop,[40,80,200]);
 assert.ok(blue[2]<150,'blue luminance drops');
 near(post(develop,[120,121,123]),[120,121,123],3);
 near(post(develop,[200,60,40]),[200,60,40],2);
});

test('develop amount zero bypasses both stages',()=>{
 const strong={...neutralAll(),amount:0,texture:80,dehaze:60,calibration:{shadowTint:50,red:[80,80],green:[0,0],blue:[0,0]} as Develop['calibration']};
 near(pre(strong,[100,140,180],allPre,{soft:[20,20,20],wide:[20,20,20]}),[100,140,180]);
 near(post({...strong,grade:{...neutralAll().grade!,highlight:[0,100,0]}},[100,140,180],{...allPost,mixer:false}),[100,140,180]);
});

test('calibration keeps white neutral and shifts saturated primaries only',()=>{
 const develop={...neutralDevelop(),calibration:{shadowTint:0,red:[60,-30],green:[20,10],blue:[-50,40]} as Develop['calibration']};
 for(const row of calibrationMatrix(develop))assert.ok(Math.abs(row.reduce((a,b)=>a+b,0)-1)<1e-9);
 near(pre(develop,[255,255,255]),[255,255,255]);
 near(pre(develop,[128,128,128]),[128,128,128]);
 const red=pre({...neutralDevelop(),calibration:{shadowTint:0,red:[60,0],green:[0,0],blue:[0,0]}},[220,30,30]);
 assert.ok(red[1]>40&&red[2]<30,'red hue moves toward orange');
 const warm=pre({...neutralDevelop(),balance:[1.5,1.1,.8]},[128,128,128]);
 assert.ok(warm[0]>warm[1]&&warm[1]>warm[2],'white balance warms grey');
});

test('detail settings use the blurred copies of the photo',()=>{
 const textured={...neutralDevelop(),texture:100};
 assert.ok(pre(textured,[150,150,150],undefined,{soft:[100,100,100]})[0]>160);
 const smoothed={...neutralDevelop(),noise:{luminance:100,color:0}};
 assert.ok(pre(smoothed,[120,120,120],undefined,{soft:[110,110,110]})[0]<118);
 const clear={...neutralDevelop(),dehaze:100};
 assert.ok(pre(clear,[200,200,200],undefined,{wide:[200,200,200]})[0]<200);
 assert.deepEqual(estimateAirlight([10,10,10,255,240,230,250,255]),[240/255,230/255,250/255]);
});

test('compositions skip the detail stage because its blurs come from one photo',()=>{
 const develop={...neutralDevelop(),clarity:40,calibration:{shadowTint:10,red:[0,0],green:[0,0],blue:[0,0]} as Develop['calibration']};
 assert.deepEqual(developStages(develop,true).pre,{calibration:true,sharpen:false,detail:false});
 assert.equal(developStages(develop,false).pre.detail,true);
});

test('all five sample presets render through both stages',()=>{
 for(const name of ['retro','film','moody','alpine','beach']){
  const source=readFileSync(new URL(`./fixtures/lightroom/${name}.xmp`,import.meta.url),'utf8');
  const develop=lightroomRecipe(parseLightroomPreset(source),name).recipe.edit.develop!;
  const stages=developStages(develop,false);
  const before=pre(develop,[100,140,180],stages.pre,{soft:[96,136,176],wide:[90,130,170]});
  assert.notDeepEqual(post(develop,before,stages.post),[100,140,180],name);
 }
});
