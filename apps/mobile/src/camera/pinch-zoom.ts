export type ZoomRange={min:number;max:number};

/** Rounded to a tenth, so a steady hand does not send a new zoom to the camera for every touch event. */
export function pinchedZoom(start:number,stretch:number,{min,max}:ZoomRange){
 return Math.min(max,Math.max(min,Math.round(start*stretch*10)/10));
}
