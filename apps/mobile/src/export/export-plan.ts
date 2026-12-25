import {filmShare} from '../frames/film-geometry';
import {cropSize,type Edit,type Settings} from '../editor/model';

export type ExportSettings=Settings & {signature?:boolean};

const maximumPixels=36_000_000;
export const tileEdge=2048;

export const outputLimit:Record<Exclude<Settings['size'],'Original'>,number>={
 '4K':3840,Alta:2048,Media:1280,'1080 px':1080,
};

export function photoExportPlan(width:number,height:number,edit:Edit,size:Settings['size'],maxEdge=Infinity){
 const crop=cropSize(width,height,edit);
 const max=Math.min(maxEdge,size==='Original'?Math.max(crop.w,crop.h):outputLimit[size]);
 const ratio=Math.min(1,max/Math.max(crop.w,crop.h));
 const w=Math.max(1,Math.round(crop.w*ratio));
 const h=Math.max(1,Math.round(crop.h*ratio));
 if(w*h>maximumPixels)throw new Error('Esta foto supera el límite de memoria a resolución completa (36 MP). Elige 4K o menos.');
 if(size!=='Original'||maxEdge!==Infinity)return {width:w,height:h};
 // Film takes its room outside the photo, so the photo keeps the pixels it had as far as memory allows.
 const grow=Math.max(1,Math.min(1/filmShare(edit.layers),Math.sqrt(maximumPixels/(w*h))));
 return grow===1?{width:w,height:h}:{width:Math.floor(w*grow),height:Math.floor(h*grow)};
}

export function* exportTiles(width:number,height:number){
 for(let y=0;y<height;y+=tileEdge){
  for(let x=0;x<width;x+=tileEdge){
   yield {x,y,width:Math.min(tileEdge,width-x),height:Math.min(tileEdge,height-y)};
  }
 }
}

export type Tile={x:number;y:number;width:number;height:number};

/** Copies a tile's RGBA rows into the full image buffer. */
export function copyTile(image:Uint8Array,imageWidth:number,tile:Tile,pixels:Uint8Array){
 const row=tile.width*4;
 for(let y=0;y<tile.height;y++)image.set(pixels.subarray(y*row,(y+1)*row),((tile.y+y)*imageWidth+tile.x)*4);
}

type PixelReader<Info>={readPixels(srcX:number,srcY:number,info:Info,destination:Uint8Array,bytesPerRow:number):unknown};

/**
 * Reads a rendered tile straight into its place in the full image. Skia clips a negative origin, so the tile's
 * first pixel lands at its own offset. A new array per tile held hundreds of megabytes until Hermes collected them.
 * The surface can be larger than the tile. What it writes past the tile belongs to tiles that are read later.
 */
export function readTile<Info extends {width:number;height:number}>(canvas:PixelReader<Info>,image:Uint8Array,info:Info,tile:Tile){
 return canvas.readPixels(-tile.x,-tile.y,info,image,info.width*4)===image;
}

export function checkExportSignal(signal?:AbortSignal){
 if(signal?.aborted)throw new Error('Exportación cancelada.');
}
