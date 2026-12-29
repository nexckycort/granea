export const framedFormats=['1:1','4:5','5:4','9:16','2:3','3:4','16:9','3:2','4:3','65:24','24:65'] as const;
export type FramedFormat=typeof framedFormats[number];
/**
 * The proportions of the area the camera fills on this phone. It is stored as an ordinary ratio, so every version that
 * reads crops can frame the photo. The three decimals tell it apart from the formats above, even at 9:16.
 */
export type ScreenFormat=`9:${number}`;

const screenPattern=/^9:\d{1,2}\.\d{3}$/;
const tallest=30,widest=3;
export function isScreenFormat(value:unknown):value is ScreenFormat{
 if(typeof value!=='string'||!screenPattern.test(value))return false;
 const height=Number(value.slice(2));
 return height>=widest&&height<=tallest;
}

export function screenFormat({width,height}:{width:number;height:number}):ScreenFormat|undefined{
 const format=`9:${Math.min(tallest,Math.max(widest,height/width*9)).toFixed(3)}`;
 return width>0&&height>0&&isScreenFormat(format)?format:undefined;
}

export function formatRatio(format:string){
 const [width=1,height=1]=format.split(':').map(Number);
 return width/height;
}

export const screenLabel='Pantalla completa';
const framedLabels:Partial<Record<string,string>>={'4:5':'4:5 · Feed','9:16':'9:16 · Historia','65:24':'65:24 · Panorámica','24:65':'24:65 · Panorámica'};
/** A translation key. */
export const formatLabel=(format:string)=>isScreenFormat(format)?screenLabel:framedLabels[format]??format;

/** Formats in the order the gesture visits them, from the tallest to the widest. */
export function formatSteps<T extends string>(formats:readonly T[]):T[]{
 return [...formats].sort((a,b)=>formatRatio(a)-formatRatio(b));
}

const cropFormats=['Libre','1:1','4:5','5:4','3:4','2:3','9:16','16:9','3:2','4:3','65:24','24:65'];
/** The crops the editor offers. A photo taken at full screen can also return to the framing of its viewfinder. */
export function cropChoices(crop:string,captured:string|undefined){
 const screen=[crop,captured].find(isScreenFormat);
 return {
  items:screen?[...cropFormats,screenLabel]:cropFormats,
  value:isScreenFormat(crop)?screenLabel:crop,
  crop:(label:string)=>label===screenLabel&&screen?screen:label,
 };
}

// Keep the preference in portrait coordinates, just like the locked viewfinder.
const quickFormats=['9:16','3:4','4:5','1:1'] as const;
export function nextFormat(format:string|undefined){
 const index=quickFormats.findIndex(item=>item===format);
 return quickFormats[(index+1)%quickFormats.length]??quickFormats[0];
}

export function orientedFormat(format:FramedFormat|ScreenFormat,landscape:boolean){
 if(!landscape)return format;
 if(format==='9:16')return '16:9';
 if(format==='3:4')return '4:3';
 if(format==='4:5')return '5:4';
 return format;
}
