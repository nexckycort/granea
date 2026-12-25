import {AlphaType,BlendMode,ColorType,Skia,type SkShader} from '@shopify/react-native-skia';
import {checkExportSignal,exportTiles,readTile,tileEdge} from '../export/export-plan';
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

/**
 * Fills the shared export buffer with the shader, one GPU tile at a time. With `onRows` the buffer holds only one
 * row of tiles, which is handed over before the next one replaces it.
 */
export async function renderTiles(shader:SkShader,width:number,height:number,take:(size:number)=>Uint8Array,signal?:AbortSignal,stamp?:Awaited<ReturnType<typeof preparePhotoStamp>>,onRows?:(rgba:Uint8Array,count:number)=>void){
 const paint=Skia.Paint();
 try{
  paint.setShader(shader);
  // The shared surface still holds older pixels, which a transparent photo must not blend with.
  paint.setBlendMode(BlendMode.Src);
  // Tiles cover every pixel, so a reused buffer needs no clearing.
  const rgba=take(width*(onRows?Math.min(tileEdge,height):height)*4);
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
   const place=onRows?{...tile,y:0}:tile;
   if(!readTile(canvas,rgba,imageInfo(width,onRows?tile.height:height),place))throw new Error('Memoria insuficiente para un bloque de exportación. Usa una resolución menor.');
   if(tile.x+tile.width===width)onRows?.(rgba,tile.height);
  }
  checkExportSignal(signal);
  return rgba;
 }finally{paint.dispose();}
}
