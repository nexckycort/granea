import {dimensions,type Ratio} from './composition';

/** Boards are laid out on pages 1080 units wide. A scale is the number of pixels per unit. */
export const scales=[1,2,3] as const;
export type Scale=typeof scales[number];
export const defaultScale:Scale=2;

/**
 * Pages are drawn on a CPU surface of 4 bytes per pixel, next to one photo that is held twice while it
 * renders. Android can grant memory it does not have, so the limit cannot rely on failed allocations.
 */
export const maxPagePixels=20_000_000;
const maxPhotoPixels=16_000_000;

export const allowedScales=(ratio:Ratio)=>{
 const [width,height]=dimensions[ratio];
 return scales.filter(scale=>width*height*scale*scale<=maxPagePixels);
};
/** The requested scale, or the largest one the ratio admits when it does not fit. */
export const fitScale=(ratio:Ratio,scale:Scale):Scale=>{
 const allowed=allowedScales(ratio);
 return allowed.includes(scale)?scale:allowed.at(-1)??1;
};

/**
 * Longest side a photo needs so that it is not enlarged when it fills an opening. `width` and `height`
 * only have to be right in proportion to each other.
 */
export function photoEdge(box:{width:number;height:number},width:number,height:number,zoom:number,scale:number){
 const factor=Math.max(box.width/width,box.height/height)*zoom*scale;
 const pixels=width*height*factor*factor;
 return Math.ceil(Math.max(width,height)*factor*Math.min(1,Math.sqrt(maxPhotoPixels/pixels)));
}

/**
 * Creates the one surface that every page of an export reuses, going down a scale when memory runs out.
 * A retry that already saved pages passes `exact`, because its pages must match them.
 */
export function openSurface<T>(make:(width:number,height:number)=>T|null,width:number,height:number,scale:Scale,exact=false){
 const candidates=exact?[scale]:scales.filter(item=>item<=scale).reverse();
 for(const candidate of candidates){
  let surface:T|null=null;
  try{surface=make(width*candidate,height*candidate);}catch{}
  if(surface)return {surface,scale:candidate};
 }
 throw new Error('No hay memoria suficiente para exportar. Cierra otras aplicaciones o elige una resolución menor.');
}
