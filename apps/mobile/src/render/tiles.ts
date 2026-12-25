import {AlphaType,BlendMode,ColorType,Skia,type SkShader} from '@shopify/react-native-skia';
import {checkExportSignal,exportTiles,readTile} from '../export/export-plan';
import type {preparePhotoStamp} from '../stamp/photo-stamp-render';
import {offscreen} from './offscreen';

const imageInfo=(width:number,height:number)=>({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});

export function assemble(rgba:Uint8Array,width:number,height:number){
 const data=Skia.Data.fromBytes(rgba);
 try{
  const image=Skia.Image.MakeImage(imageInfo(width,height),data,width*4);
  if(!image)throw new Error('Memoria insuficiente. Usa una resolución menor.');
  return image;
 }finally{data.dispose();}
}

/** Fills the shared export buffer with the shader, one GPU tile at a time. */
export async function renderTiles(shader:SkShader,width:number,height:number,take:(size:number)=>Uint8Array,signal?:AbortSignal,stamp?:Awaited<ReturnType<typeof preparePhotoStamp>>){
 const paint=Skia.Paint();
 try{
  paint.setShader(shader);
  // The shared surface still holds older pixels, which a transparent photo must not blend with.
  paint.setBlendMode(BlendMode.Src);
  // Tiles cover every pixel, so a reused buffer needs no clearing.
  const rgba=take(width*height*4);
  const info=imageInfo(width,height);
  // Shaders sample in full-image coordinates, so neighborhoods work across tile edges.
  for(const tile of exportTiles(width,height)){
   await new Promise<void>(resolve=>setTimeout(resolve,0));
   checkExportSignal(signal);
   // A preview may have replaced the shared surface since the last tile.
   const target=offscreen(tile.width,tile.height);
   if(!target)throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
   const {surface,canvas}=target;
   canvas.save();
   try{
    canvas.translate(-tile.x,-tile.y);
    canvas.drawRect(Skia.XYWHRect(tile.x,tile.y,tile.width,tile.height),paint);
    stamp?.draw(canvas);
   }finally{canvas.restore();}
   surface.flush();
   if(!readTile(canvas,rgba,info,tile))throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
  }
  checkExportSignal(signal);
  return rgba;
 }finally{paint.dispose();}
}
