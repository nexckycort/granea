import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'bun:test';
import CanvasKitInit,{type Canvas,type ImageInfo} from 'canvaskit-wasm';
import {exportTiles,readTile} from '../src/export/export-plan';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const position=CK.RuntimeEffect.Make(`
half4 main(float2 p){
 float2 pixel=floor(p);
 return half4(mod(pixel.x,256.)/255.,mod(pixel.y,256.)/255.,(floor(pixel.x/256.)*16.+floor(pixel.y/256.))/255.,1.);
}`)!;

/** Native Skia writes into the given array. CanvasKit needs its own heap, so this copies in and out of it. */
const nativeReader=(canvas:Canvas)=>({readPixels(x:number,y:number,info:ImageInfo,image:Uint8Array,rowBytes:number){
 const heap=CK.Malloc(Uint8Array,image.length);
 try{
  heap.toTypedArray().set(image);
  if(!canvas.readPixels(x,y,info,heap,rowBytes))return null;
  image.set(heap.toTypedArray() as Uint8Array);
  return image;
 }finally{CK.Free(heap);}
}});

test('tiles land in place without a buffer per tile, even from a larger shared surface',()=>{
 const width=2100,height=2060;
 const info={width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Premul,colorSpace:CK.ColorSpace.SRGB};
 const image=new Uint8Array(width*height*4);
 // Earlier work can leave the shared surface larger than a tile and full of old pixels.
 const surface=CK.MakeSurface(2080,2070)!;
 const canvas=surface.getCanvas();
 const paint=new CK.Paint();
 const shader=position.makeShader([]);
 paint.setShader(shader);
 for(const tile of exportTiles(width,height)){
  canvas.clear(CK.MAGENTA);
  canvas.save();
  canvas.translate(-tile.x,-tile.y);
  canvas.drawRect(CK.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
  canvas.restore();
  assert.equal(readTile(nativeReader(canvas),image,info,tile),true);
 }
 shader.delete();paint.delete();surface.delete();
 let wrong=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  if(image[i]!==x%256||image[i+1]!==y%256||image[i+2]!==(x>>8)*16+(y>>8)||image[i+3]!==255)wrong++;
 }
 assert.equal(wrong,0);
});

test('a failed read, or one that ignores the export buffer, is reported',()=>{
 const image=new Uint8Array(16);
 const tile={x:0,y:0,width:2,height:2};
 assert.equal(readTile({readPixels:()=>null},image,{width:2,height:2},tile),false);
 assert.equal(readTile({readPixels:()=>new Uint8Array(16)},image,{width:2,height:2},tile),false);
});
