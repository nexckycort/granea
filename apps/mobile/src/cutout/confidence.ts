import type {Size} from './cutout-shader';

/** How sure a model is that each place belongs to something, row by row over the whole photo. 255 is certain. */
export type ConfidenceMask=Size&{confidence:Uint8Array};

/** Splits the planes a detector returned one after another. Rejects anything that does not fit the size asked for. */
export function readPlanes(value:unknown,{width,height}:Size):ConfidenceMask[]{
 const count=width*height;
 if(!(value instanceof Uint8Array)||!value.length||value.length%count)throw new Error('La detección devolvió un resultado que no se puede leer.');
 return Array.from({length:value.length/count},(_,plane)=>({width,height,confidence:value.subarray(plane*count,(plane+1)*count)}));
}

/** Share of the photo that is more likely inside than outside, and the mean confidence there, from 0 to 1. */
export function certainty({confidence}:ConfidenceMask){
 let area=0,sum=0;
 for(const value of confidence)if(value>127){area++;sum+=value;}
 return {coverage:area/confidence.length,mean:area?sum/area/255:0};
}

/**
 * Models give scattered, weak answers when a photo does not contain what they look for. On the sample
 * landscapes those stay under 0.7 on average, while people and hair stay above 0.9.
 */
export function convincing(mask:ConfidenceMask){
 const {coverage,mean}=certainty(mask);
 return coverage>=.002&&mean>=.8;
}

/** Saliency is relative to the scene. Reject weak or nearly uniform maps before stretching their range. */
export function objectMask(planes:ConfidenceMask[]):ConfidenceMask|undefined{
 if(planes.length!==1)return;
 const {width,height,confidence}=planes[0];
 let low=255,high=0;
 for(const value of confidence){
  low=Math.min(low,value);
  high=Math.max(high,value);
 }
 if(high-low<.35*255||high<.8*255)return;
 const mask={width,height,confidence:confidence.map(value=>Math.round((value-low)*255/(high-low)))};
 const {coverage,mean}=certainty(mask);
 return coverage>=.01&&coverage<=.95&&mean>=.8?mask:undefined;
}
