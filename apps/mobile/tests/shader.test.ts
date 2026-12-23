import {exportTiles} from "../src/export/export-plan.ts";
import {lutShaderSource,parseCube} from "../src/presets/cube-lut.ts";
import {spatialShaderSource,spatialUniforms} from "../src/render/spatial-effects.ts";
import {blendModes,compositionShaderSource,compositionUniforms,defaultFraming,validateComposition,type Composition} from "../src/composition/composition.ts";
import {pointKinds,specializeLayerShader} from '../src/layers/layer-shader.ts';
import {layerPasses,layerUniforms,validateLayers} from '../src/layers/layers.ts';
import {test} from 'bun:test';
import assert from 'node:assert/strict';
import CanvasKitInit from 'canvaskit-wasm';
import {createRequire} from 'node:module';
import path from 'node:path';
import {shaderSource,uniforms} from '../src/render/shader.ts';
import {freshEdit,type Edit} from '../src/editor/model.ts';
const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const fx=CK.RuntimeEffect.Make(shaderSource);
test('SkSL compiles and every declared uniform is supplied',()=>{
 assert.ok(fx);const u=uniforms(freshEdit(),4,4,4,4);
 const vals=Array.from({length:fx.getUniformCount()},(_,i)=>u[fx.getUniformName(i)]).flat();
 assert.equal(vals.length,fx.getUniformFloatCount());assert.ok(vals.every(Number.isFinite));
});
const info={width:4,height:4,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB};
function render(edit:Edit){
 assert.ok(fx);
 const pixels=Uint8Array.from(Array.from({length:16},()=>[100,140,180,255]).flat());
 const img=CK.MakeImage(info,pixels,16)!;
 const child=img.makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Linear,CK.MipmapMode.None);
 const surface=CK.MakeSurface(4,4)!;
 const u=uniforms(edit,4,4,4,4);const packed=Array.from({length:fx.getUniformCount()},(_,i)=>u[fx.getUniformName(i)]).flat();
 const sh=fx.makeShaderWithChildren(packed,[child]);
 const layers=layerUniforms(edit.layers??[],4,4);
 const layerFx=layers.count?CK.RuntimeEffect.Make(specializeLayerShader(pointKinds(layers))):null;
 if(layers.count)assert.ok(layerFx);
 const composed=layerFx ? layerFx.makeShaderWithChildren(Array.from({length:layerFx.getUniformCount()},(_,i)=>(layers as unknown as Record<string,number[]>)[layerFx.getUniformName(i)]!).flat(),[sh]) : null;
 const paint=new CK.Paint();paint.setShader(composed??sh);
 surface.getCanvas().drawRect(CK.XYWHRect(0,0,4,4),paint);surface.flush();
 const result=surface.makeImageSnapshot();const data=result.readPixels(0,0,info) as Uint8Array;
 const arr=Array.from(data.slice(0,4));result.delete();paint.delete();composed?.delete();layerFx?.delete();sh.delete();child.delete();img.delete();surface.delete();return arr;
}
test('neutral shader preserves input RGB to rounding precision',()=>{
 const [r,g,b,a]=render(freshEdit());assert.ok(Math.abs(r-100)<=2&&Math.abs(g-140)<=2&&Math.abs(b-180)<=2);assert.equal(a,255);
});
test('exposure, black and white and curves change actual image pixels',()=>{
 const base=freshEdit(), bright=render({...base,exposure:25});assert.ok(bright[0]>100);
 const mono=render({...base,saturation:-100});assert.ok(Math.abs(mono[0]-mono[1])<=1&&Math.abs(mono[1]-mono[2])<=1);
 const curved=render({...base,curves:{...base.curves,RGB:[0,.45,.65,.9,1]}});assert.ok(curved[0]>100);
});

test('ordered layers render differently and disabled layers are bypassed',()=>{
 const invert={id:'1',type:'invert',amount:100,intensity:100,enabled:true} as const;
 const exposure={...invert,id:'2',type:'exposure',amount:25} as const;
 const edit={...freshEdit(),layers:[invert,exposure]};
 assert.notDeepEqual(render(edit),render({...edit,layers:[exposure,invert]}));
 assert.deepEqual(render({...edit,layers:[{...invert,enabled:false}]}),render(freshEdit()));
 assert.deepEqual(validateLayers(JSON.parse(JSON.stringify(edit.layers))),edit.layers);
 assert.equal(validateLayers([{...invert,intensity:500}])[0].intensity,100);
});

test('the instant frame changes border pixels and can be hidden for export',()=>{
 const base=freshEdit();
 const frame={id:'frame',type:'instant-frame',amount:20,intensity:100,enabled:true} as const;
 assert.notDeepEqual(render({...base,layers:[frame]}),render(base));
 assert.deepEqual(render({...base,layers:[{...frame,enabled:false}]}),render(base));
});

test('the composition shader renders both halves and all blend modes',()=>{
 const compiled=CK.RuntimeEffect.Make(compositionShaderSource);
 assert.ok(compiled);
 const fx=compiled;
 const a=CK.RuntimeEffect.Make('half4 main(float2 p){return half4(.2,.4,.8,1.);}')!;
 const b=CK.RuntimeEffect.Make('half4 main(float2 p){return half4(.7,.3,.5,1.);}')!;
 const first=a.makeShader([]);
 const second=b.makeShader([]);
 const surface=CK.MakeSurface(4,4)!;
 const paint=new CK.Paint();
 const composition:Composition={
  kind:'double-exposure',source:{uri:'second',preview:'second',width:4,height:4},
  first:defaultFraming,second:defaultFraming,blend:'Normal',opacity:100,swapped:false,
 };
 function pixel(value:Composition,x:number){
  const u:Record<string,number[]>=compositionUniforms(value,4,4,1);
  const packed=Array.from({length:fx.getUniformCount()},(_,i)=>u[fx.getUniformName(i)]).flat();
  const shader=fx.makeShaderWithChildren(packed,[first,second]);
  paint.setShader(shader);
  surface.getCanvas().drawRect(CK.XYWHRect(0,0,4,4),paint);
  const image=surface.makeImageSnapshot();
  const bytes=image.readPixels(0,0,info) as Uint8Array;
  const red=bytes[x*4];
  image.delete();shader.delete();
  return red;
 }
 const expected=[.7,.76,.14,.7,.2,.9,.28];
 blendModes.forEach((blend,i)=>assert.ok(Math.abs(pixel({...composition,blend},0)-expected[i]*255)<=2,blend));
 assert.ok(Math.abs(pixel({...composition,opacity:0},0)-51)<=2);
 const masked:Composition={...composition,mask:{segments:[[.125,.125,.125,.875]],radius:.15,softness:.3,invert:false}};
 assert.ok(Math.abs(pixel(masked,0)-178)<=2);
 assert.ok(Math.abs(pixel(masked,3)-51)<=2);
 assert.ok(Math.abs(pixel({...masked,mask:{...masked.mask!,invert:true}},3)-178)<=2);
 const half={...composition,kind:'half-frame'} as const;
 assert.ok(pixel(half,0)<pixel(half,3));
 assert.ok(pixel({...half,swapped:true},0)>pixel({...half,swapped:true},3));
 paint.delete();surface.delete();first.delete();second.delete();a.delete();b.delete();fx.delete();
});

test('a saved composition restores both framings and clamps invalid values',()=>{
 const composition:Composition={
  kind:'half-frame',source:{uri:'capture.jpg',preview:'preview.jpg',width:3024,height:4032},
  first:{x:.1,y:-.2,zoom:1.6,rotation:12},second:defaultFraming,blend:'Normal',opacity:70,swapped:true,
 };
 assert.deepEqual(validateComposition(JSON.parse(JSON.stringify(composition))),composition);
 assert.equal(validateComposition({...composition,opacity:1000})?.opacity,100);
 assert.equal(validateComposition({...composition,source:{...composition.source,height:0}}),undefined);
});

test("spatial shaders compile and keep point effects in stack order",()=>{
 const effect=CK.RuntimeEffect.Make(spatialShaderSource('fisheye'));
 assert.ok(effect);
 const layers=[
  {id:"1",type:"exposure",amount:20,intensity:100,enabled:true},
  {id:"2",type:"fisheye",amount:35,intensity:100,enabled:true},
  {id:"3",type:"grain",amount:18,intensity:100,enabled:true},
 ] as const;
 assert.deepEqual(layerPasses(layers,640,480).map(pass=>pass.kind),["point","spatial","point"]);
 const u:Record<string,number[]>=spatialUniforms(layers[1],640,480);
 const packed=Array.from({length:effect.getUniformCount()},(_,i)=>u[effect.getUniformName(i)]).flat();
 assert.equal(packed.length,effect.getUniformFloatCount());
 effect.delete();
});

test('3D LUT trilinear interpolation samples the expected intermediate color',()=>{
 const lut=parseCube('LUT_3D_SIZE 2\n1 1 1\n0 1 1\n1 0 1\n0 0 1\n1 1 0\n0 1 0\n1 0 0\n0 0 0');
 const texture=CK.MakeImage({...info,width:2,height:4},Uint8Array.from(atob(lut.data),value=>value.charCodeAt(0)),8)!;
 const sampler=texture.makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Linear,CK.MipmapMode.None);
 const input=CK.RuntimeEffect.Make('half4 main(float2 p){return half4(.2,.4,.8,1.);}')!;
 const child=input.makeShader([]);
 const effect=CK.RuntimeEffect.Make(lutShaderSource);
 assert.ok(effect);
 const shader=effect.makeShaderWithChildren([2,1,0,0,0,1,1,1],[child,sampler]);
 const paint=new CK.Paint();
 const surface=CK.MakeSurface(4,4)!;
 paint.setShader(shader);
 surface.getCanvas().drawRect(CK.XYWHRect(0,0,4,4),paint);
 const image=surface.makeImageSnapshot();
 const values=image.readPixels(0,0,info) as Uint8Array;
 [204,153,51].forEach((expected,index)=>assert.ok(Math.abs(values[index]-expected)<=2));
 image.delete();surface.delete();paint.delete();shader.delete();effect.delete();child.delete();input.delete();sampler.delete();texture.delete();
});

test('region rendering preserves global shader coordinates across a tile boundary',()=>{
 const width=2052,height=4;
 const effect=CK.RuntimeEffect.Make('half4 main(float2 p){return half4(fract(p.x/17.),.4,.7,1.);}')!;
 const shader=effect.makeShader([]);
 const paint=new CK.Paint();
 paint.setShader(shader);
 const flat=CK.MakeSurface(width,height)!;
 const tiled=CK.MakeSurface(width,height)!;
 flat.getCanvas().drawRect(CK.XYWHRect(0,0,width,height),paint);
 for(const tile of exportTiles(width,height)){
  const patch=CK.MakeSurface(tile.width,tile.height)!;
  const canvas=patch.getCanvas();
  canvas.translate(-tile.x,-tile.y);
  canvas.drawRect(CK.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
  const snapshot=patch.makeImageSnapshot();
  tiled.getCanvas().drawImage(snapshot,tile.x,tile.y);
  snapshot.delete();patch.delete();
 }
 const sample={...info,width:8};
 const a=flat.makeImageSnapshot(),b=tiled.makeImageSnapshot();
 assert.deepEqual(a.readPixels(2044,0,sample),b.readPixels(2044,0,sample));
 a.delete();b.delete();flat.delete();tiled.delete();paint.delete();shader.delete();effect.delete();
});
