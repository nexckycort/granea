import {clamp} from './model';

/** Where the photo sits inside its frame. Offsets are measured from the center of the frame. */
export type Zoom={scale:number;x:number;y:number};
type Point={x:number;y:number};
type Size={width:number;height:number};
export const unzoomed:Zoom={scale:1,x:0,y:0};

const most=5;
/** Scale a double tap reaches. */
const close=2.5;

/** Past a limit the photo keeps following the fingers, at a growing resistance that never exceeds `reach`. */
function resist(over:number,reach:number){return reach*over/(over+reach);}
function soft(value:number,min:number,max:number,reach:number){
 if(value<min)return min-resist(min-value,reach);
 if(value>max)return max+resist(value-max,reach);
 return value;
}

/** How far the photo can move to each side before its edge enters the frame. */
export function bounds(scale:number,{width,height}:Size){
 return {x:Math.max(0,width*(scale-1)/2),y:Math.max(0,height*(scale-1)/2)};
}

/** Keeps the point of the photo that was under `from` under `to` while the scale changes. */
function around(zoom:Zoom,scale:number,from:Point,to:Point):Zoom{
 const ratio=scale/zoom.scale;
 return {scale,x:to.x-(from.x-zoom.x)*ratio,y:to.y-(from.y-zoom.y)*ratio};
}

export function pinch(start:Zoom,stretch:number,from:Point,to:Point):Zoom{
 const wanted=start.scale*stretch;
 const scale=wanted<1?1-resist(1-wanted,.35):wanted>most?most+resist(wanted-most,1.5):wanted;
 return around(start,scale,from,to);
}

export function pan(start:Zoom,dx:number,dy:number,frame:Size):Zoom{
 const limit=bounds(start.scale,frame);
 return {scale:start.scale,x:soft(start.x+dx,-limit.x,limit.x,60),y:soft(start.y+dy,-limit.y,limit.y,60)};
}

/** The nearest place where the photo fills its frame. `focus` stays still while the scale returns to its limit. */
export function settled(zoom:Zoom,frame:Size,focus:Point={x:0,y:0}):Zoom{
 const scale=clamp(zoom.scale,1,most);
 const next=scale===zoom.scale?zoom:around(zoom,scale,focus,focus);
 const limit=bounds(scale,frame);
 return {scale,x:clamp(next.x,-limit.x,limit.x),y:clamp(next.y,-limit.y,limit.y)};
}

/** Points per second below which letting go stops the photo at once. */
const glide=120;
/** Speed a photo may hit its edge with, so the bounce stays small. */
const impact=900;
export type Landing={kind:'rest'|'glide'}|{kind:'edge';at:number;velocity:number};

/** What a photo does along one axis when the finger leaves it at `velocity` points per second. */
export function landing(position:number,velocity:number,limit:number):Landing{
 const edge=clamp(position,-limit,limit);
 if(edge!==position)return {kind:'edge',at:edge,velocity:0};
 if(Math.abs(velocity)<=glide||limit===0)return {kind:'rest'};
 // The default deceleration carries it half a second worth of its speed.
 const end=position+velocity/2;
 if(Math.abs(end)<=limit)return {kind:'glide'};
 return {kind:'edge',at:clamp(end,-limit,limit),velocity:clamp(velocity,-impact,impact)};
}

/** A double tap brings the touched point closer, and a second one returns to the whole photo. */
export function toggled(zoom:Zoom,frame:Size,at:Point):Zoom{
 return zoom.scale>1.02?unzoomed:settled(around(zoom,close,at,at),frame);
}
