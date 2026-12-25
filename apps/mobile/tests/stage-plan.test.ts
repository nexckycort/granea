import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import type {EffectLayer} from '../src/layers/layers';
import {spatialEffects,spatialSamples,spatialShaderSource,spatialUniforms,type SpatialId} from '../src/render/spatial-effects';
import {planStages,sourceStageSize} from '../src/render/stage-plan';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});

test('a shader that samples more than once never contains another shader',()=>{
 const stages=planStages([1,4,1,25,1,1,9,1,9,2].map((samples,id)=>({samples,id})));
 assert.deepEqual(stages.map(stage=>stage.map(link=>link.samples)),[[1],[4,1],[25,1,1],[9,1],[9],[2]]);
 for(const stage of stages)assert.ok(stage.slice(1).every(link=>link.samples===1));
 assert.deepEqual(planStages([{samples:9}]).length,1);
 assert.deepEqual(planStages([]),[]);
});

test('each spatial program compiles only its own samples',()=>{
 for(const {id} of spatialEffects){
  const source=spatialShaderSource(id);
  const compiled=source.split('sourceImage.eval(').length-1;
  // The film glow also reads its map four times, and declares two more for the work of drawing that map.
  const maps=source.split('glowMap.eval(').length-1;
  assert.equal(compiled+(maps?maps+2:0),spatialSamples(id),id+' declares the wrong sample count');
  assert.ok(compiled<=9);
  const effect=CK.RuntimeEffect.Make(source,error=>{throw new Error(id+': '+error);});
  assert.ok(effect);
  effect.delete();
 }
});

test('an intermediate image keeps the detail of a crop within the pixel limit',()=>{
 const limit=36_000_000;
 // The whole photo at a reduced size needs no more pixels than the output.
 assert.deepEqual(sourceStageSize({width:1080,height:1350},{width:4320,height:5400},{w:4320,h:5400},limit),{width:1080,height:1350});
 // A square crop of a tall photo at full size keeps every source row.
 assert.deepEqual(sourceStageSize({width:1000,height:1000},{width:1000,height:2000},{w:1000,h:1000},limit),{width:2000,height:2000});
 // A quarter turn stretches the photo across the output's axes.
 const turned=sourceStageSize({width:3000,height:4000},{width:4000,height:3000},{w:3000,h:4000},limit);
 assert.ok(turned.width>=3999);
 const large=sourceStageSize({width:6000,height:6000},{width:6000,height:12000},{w:6000,h:6000},limit);
 assert.ok(large.width*large.height<=limit);
});

/** Renders spatial layers one stage at a time over procedural stripes, as the engine does. */
function render(types:SpatialId[],width:number,height:number){
 const pattern=CK.RuntimeEffect.Make('uniform float2 size;half4 main(float2 p){float2 uv=p/size;return half4(.2+.7*step(.5,fract(uv.x*9.)),.2+.6*uv.y,.3+.5*step(.5,fract(uv.y*6.)),1.);}')!;
 let child=pattern.makeShader([width,height]);
 let pixels:Uint8Array|undefined;
 for(const type of [undefined,...types]){
  if(type){
   const layer:EffectLayer={id:type,type,amount:60,intensity:100,enabled:true};
   const effect=CK.RuntimeEffect.Make(spatialShaderSource(type))!;
   const values:Record<string,number[]>=spatialUniforms(layer,width,height);
   child=effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,i)=>values[effect.getUniformName(i)]!).flat(),[child]);
  }
  const surface=CK.MakeSurface(width,height)!,paint=new CK.Paint();
  paint.setShader(child);
  surface.getCanvas().drawRect(CK.XYWHRect(0,0,width,height),paint);
  const image=surface.makeImageSnapshot();
  const info={width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB};
  pixels=image.readPixels(0,0,info) as Uint8Array;
  child=CK.MakeImage(info,pixels,width*4)!.makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Linear,CK.MipmapMode.None);
  image.delete();surface.delete();paint.delete();
 }
 return pixels!;
}

test('stacked spatial effects match between a preview and a 3× export',()=>{
 const width=180,height=120,factor=3;
 const plain=render([],width,height);
 for(const types of [['gaussian-blur','gaussian-blur'],['bloom','aberration'],['pixelate','mirror']] satisfies SpatialId[][]){
  const small=render(types,width,height),large=render(types,width*factor,height*factor);
  let difference=0,effect=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let channel=0;channel<3;channel++){
   let sum=0;
   for(let dy=0;dy<factor;dy++)for(let dx=0;dx<factor;dx++)sum+=large[((y*factor+dy)*width*factor+x*factor+dx)*4+channel]!;
   const at=(y*width+x)*4+channel;
   difference+=Math.abs(small[at]!-sum/factor**2);
   effect+=Math.abs(small[at]!-plain[at]!);
  }
  const pixels=width*height*3;
  assert.ok(effect/pixels>3,types.join()+' had no visible effect');
  assert.ok(difference<effect/2,`${types.join()} differs by ${difference/pixels} for an effect of ${effect/pixels}`);
 }
},30_000);
