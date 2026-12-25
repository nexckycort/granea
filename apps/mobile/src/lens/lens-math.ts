import type {Lens} from './lens';

/** Rings of the big kernel around its centre. Ring k holds 6k samples, so every sample covers the same area. */
const rings=5;
export const gatherSamples=1+3*rings*(rings+1);
/** The small kernel fills the gaps between the samples of the big one. */
const fillRings=2;
export const fillSamples=1+3*fillRings*(fillRings+1);
const spacing=1/(rings+.5);

/** Blur radius over the short edge of the photo at f/1 for places at opposite ends of the depth range. */
const strength=.075;
/** Distances this close to the focus stay sharp. Depth estimates ripple, and real focus fades in just as slowly. */
const tolerance=.035;
/** The map exaggerates relief close to the camera, where one unit of nearness is a few centimetres. */
const foreground=.5;

/** Short edge the blur is worked out at. Blurred areas hold no finer detail, so exports share it with the preview. */
export const workEdge=960;
export function workSize(sourceW:number,sourceH:number,width:number,height:number){
 // The stage covers the whole photo, which a crop may have stretched to the shape of the output.
 const density=Math.max(width/sourceW,height/sourceH),short=Math.min(sourceW,sourceH);
 const scale=Math.min(1,density,workEdge/short);
 return {width:Math.max(1,Math.round(sourceW*scale)),height:Math.max(1,Math.round(sourceH*scale))};
}

/** Where the light of a disc goes, as offsets inside the unit aperture with the ring they belong to. */
export function apertureSamples({blades,roundness}:Pick<Lens,'blades'|'roundness'>,ringCount=rings){
 const samples:number[]=[],sector=Math.PI*2/blades,round=roundness/100;
 for(let ring=1;ring<=ringCount;ring++)for(let i=0;i<ring*6;i++){
  // Half a step of turn per ring keeps samples of neighbouring rings apart.
  const angle=(i+(ring%2)/2)*Math.PI/(3*ring);
  const inside=((angle+sector/4)%sector+sector)%sector-sector/2;
  const edge=Math.cos(sector/2)/Math.cos(inside);
  const reach=ring/(ringCount+.5)*(edge+(1-edge)*round);
  samples.push(Math.cos(angle)*reach,Math.sin(angle)*reach,ring/(ringCount+.5));
 }
 return samples;
}

/** Blur in pixels of a picture whose short edge is `edge`. x: focus, y: scale, z: tolerance, w: foreground share. */
export const focusUniform=(aperture:number,focus:number,edge:number)=>[focus,strength*edge/aperture,tolerance,foreground];

/** The widest blur in the photo, on each side of the focus, for that same picture. */
export function reaches(aperture:number,focus:number,edge:number){
 const scale=strength*edge/aperture;
 return {near:Math.max(0,1-focus-tolerance)*scale*foreground,far:Math.max(0,focus-tolerance)*scale};
}

export const fillSpread=spacing*.66;
