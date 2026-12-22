import type {Lab} from './model';

const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;

/** Converts sRGB bytes to OKLab, where equal steps look alike and lightness is separate from hue. */
export function oklab(red:number,green:number,blue:number):Lab{
 const r=linear(red/255),g=linear(green/255),b=linear(blue/255);
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 return [
  .2104542553*l+.793617785*m-.0040720468*s,
  1.9779984951*l-2.428592205*m+.4505937099*s,
  .0259040371*l+.7827717662*m-.808675766*s,
 ];
}
export const hexLab=(hex:string)=>oklab(parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16));

const middle=(values:number[])=>values.sort((a,b)=>a-b)[values.length>>1]!;

/** Typical color under the brush. `brightest` keeps only that share of cells, to skip gums and lips. */
export function referenceColor(rgba:Uint8Array,mask:Uint8Array,brightest=1):Lab|undefined{
 let colors:Lab[]=[];
 for(let i=0;i<mask.length;i++)if(mask[i]!>150)colors.push(oklab(rgba[i*4]!,rgba[i*4+1]!,rgba[i*4+2]!));
 if(!colors.length)return;
 if(brightest<1)colors=colors.sort((a,b)=>b[0]-a[0]).slice(0,Math.max(1,Math.ceil(colors.length*brightest)));
 return [middle(colors.map(c=>c[0])),middle(colors.map(c=>c[1])),middle(colors.map(c=>c[2]))];
}
