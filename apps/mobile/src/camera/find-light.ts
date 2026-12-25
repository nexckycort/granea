/** Cells per side of the copy in which the light is searched, whatever the shape of the photo. */
export const lightGrid=24;

/** Average of 16 points per cell, so a small lamp is not lost between samples. `turn` and `photoSize` lead from the frame to the pixels. */
export const lightGridSource=`
uniform shader photo;
uniform float2 photoSize;
uniform float4 turn;
half4 main(float2 p){
 float3 sum=float3(0.);
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
  float2 q=(floor(p)+(float2(float(x),float(y))+.5)*.25)/${lightGrid}.-.5;
  sum+=float3(photo.eval((float2(dot(q,turn.xy),dot(q,turn.zw))+.5)*photoSize).rgb);
 }
 return half4(half3(sum/16.),1.);
}`;

/** `clarity` goes from 0, when no area stands out, to 1. */
export type FoundLight={x:number;y:number;clarity:number};

/**
 * Finds the brightest area in a square RGBA copy of the framed photo. The viewfinder and the import of the capture both
 * use it, so they agree without sharing a value. The result changes little when the pixels change little: the centre of
 * a bright area moves less than its brightest pixel, and `clarity` fades instead of switching.
 */
export function findLight(pixels:ArrayLike<number>,grid:number):FoundLight{
 'worklet';
 const count=grid*grid;
 const light:number[]=[],soft:number[]=[];
 let mean=0;
 for(let i=0;i<count;i++){
  const value=(.2126*pixels[i*4]!+.7152*pixels[i*4+1]!+.0722*pixels[i*4+2]!)/255;
  light.push(value);
  mean+=value/count;
 }
 let peak=0;
 for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
  let sum=0,size=0;
  for(let j=Math.max(0,y-1);j<=Math.min(grid-1,y+1);j++)for(let i=Math.max(0,x-1);i<=Math.min(grid-1,x+1);i++){sum+=light[j*grid+i]!;size++;}
  const value=sum/size;
  soft.push(value);
  peak=Math.max(peak,value);
 }
 const step=(from:number,to:number,value:number)=>{
  const t=Math.min(1,Math.max(0,(value-from)/(to-from)));
  return t*t*(3-2*t);
 };
 const clarity=step(.1,.28,peak-mean)*step(.4,.65,peak);
 if(!(clarity>0))return {x:.5,y:.5,clarity:0};
 const floor=mean+(peak-mean)*.6;
 let cx=.5,cy=.5;
 // The first round takes the whole frame. The next ones lean towards the larger of two separate lights.
 for(let round=0;round<4;round++){
  let total=0,sx=0,sy=0;
  for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
   const above=soft[y*grid+x]!-floor;
   if(above<=0)continue;
   const u=(x+.5)/grid,v=(y+.5)/grid;
   const near=round===0?1:Math.exp(-((u-cx)**2+(v-cy)**2)/.08);
   const weight=above*above*near;
   total+=weight;sx+=weight*u;sy+=weight*v;
  }
  if(!(total>0))break;
  cx=sx/total;cy=sy/total;
 }
 return {x:cx,y:cy,clarity};
}

/** The rest of the way keeps the placements of a light apart, or varying it would change nothing in a clear scene. */
const pull=.65;
/** Moves a light from its fixed place towards the one found, as far as the scene is clear about it. */
export function followedPlace(fixed:{x:number;y:number},found:FoundLight){
 'worklet';
 const part=found.clarity*pull;
 return {x:fixed.x+(found.x-fixed.x)*part,y:fixed.y+(found.y-fixed.y)*part};
}

/** What the viewfinder shows (`x`, `y`, `clarity`) and what it is moving towards. Times are in milliseconds. */
export type LightTrack=FoundLight&{target:FoundLight;shownAt:number;readAt:number;failures:number};
/** Time in which about two thirds of a movement are done. */
const easing=220;
/** After this long without a frame, such as behind another screen, the light starts at its new place. */
const pause=1000;

export function newLightTrack():LightTrack{
 'worklet';
 return {x:.5,y:.5,clarity:0,target:{x:.5,y:.5,clarity:0},shownAt:-1e9,readAt:-1e9,failures:0};
}

/** Eases what is shown towards the last light found. */
export function moveLight(track:LightTrack,now:number){
 'worklet';
 const {target}=track,elapsed=now-track.shownAt;
 const part=elapsed>pause||elapsed<0?1:1-Math.exp(-elapsed/easing);
 // A light that was not visible has no place to come from.
 const travel=track.clarity<.02?1:part;
 if(target.clarity>0){
  track.x+=(target.x-track.x)*travel;
  track.y+=(target.y-track.y)*travel;
 }
 track.clarity+=(target.clarity-track.clarity)*part;
 track.shownAt=now;
}

const readInterval=160;
/** Reading may take one part in this many of the time, so a phone that is slow to read does it less often. */
const readShare=20;

export function noteRead(track:LightTrack,found:FoundLight|undefined,started:number,ended:number){
 'worklet';
 if(found){
  track.target=found;
  track.failures=0;
  track.readAt=ended+Math.max(readInterval,(ended-started)*readShare);
  return;
 }
 track.target={x:track.x,y:track.y,clarity:0};
 track.failures++;
 track.readAt=ended+Math.min(30_000,1000*2**track.failures);
}
