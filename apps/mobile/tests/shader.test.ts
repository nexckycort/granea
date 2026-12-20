import {test} from 'node:test';
import assert from 'node:assert/strict';
import CanvasKitInit from 'canvaskit-wasm';
import {createRequire} from 'node:module';
import path from 'node:path';
import {shaderSource,uniforms} from '../src/shader.ts';
import {freshEdit,type Edit} from '../src/model.ts';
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
 const sh=fx.makeShaderWithChildren(packed,[child]);const paint=new CK.Paint();paint.setShader(sh);
 surface.getCanvas().drawRect(CK.XYWHRect(0,0,4,4),paint);surface.flush();
 const result=surface.makeImageSnapshot();const data=result.readPixels(0,0,info) as Uint8Array;
 const arr=Array.from(data.slice(0,4));result.delete();paint.delete();sh.delete();child.delete();img.delete();surface.delete();return arr;
}
test('neutral shader preserves input RGB to rounding precision',()=>{
 const [r,g,b,a]=render(freshEdit());assert.ok(Math.abs(r-100)<=2&&Math.abs(g-140)<=2&&Math.abs(b-180)<=2);assert.equal(a,255);
});
test('exposure, black and white and curves change actual image pixels',()=>{
 const base=freshEdit(), bright=render({...base,exposure:25});assert.ok(bright[0]>100);
 const mono=render({...base,saturation:-100});assert.ok(Math.abs(mono[0]-mono[1])<=1&&Math.abs(mono[1]-mono[2])<=1);
 const curved=render({...base,curves:{...base.curves,RGB:[0,.45,.65,.9,1]}});assert.ok(curved[0]>100);
});
