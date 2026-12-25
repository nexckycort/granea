import {lightKinds,type LightKind} from '../camera/viewfinder-look';
import {finite} from '../lib/validate';

/** `prism` already names a spatial effect, so the layers of camera lights carry a prefix. */
export type LightId=`light-${LightKind}`;
export type Placement={x:number;y:number};
/** Where the light of a layer sits. Without `x` and `y`, the variant decides. */
export type LightSettings={variant?:number;x?:number;y?:number};

export const lightId=(kind:LightKind):LightId=>`light-${kind}`;
export const lightKind=(type:string)=>lightKinds.find(kind=>lightId(kind)===type);

/** Position in the frame and angle in degrees. Edge leaks enter along their angle, so it also names the side. */
const placements:Record<LightKind,readonly (readonly [x:number,y:number,angle:number])[]>={
 'warm-veil':[[.04,.08,0],[.96,.12,0],[.5,0,0],[.94,.92,0]],
 'soft-burn':[[0,.3,0],[1,.64,20],[.28,0,70],[.8,1,-35]],
 'orange-glow':[[.2,.18,0],[.8,.2,0],[.78,.76,0],[.22,.8,0]],
 'faceted-glass':[[.14,.12,8],[.87,.14,32],[.86,.86,18],[.13,.84,44]],
 prism:[[.18,.24,-52],[.82,.3,-128],[.5,.1,-12],[.3,.82,28]],
 'edge-leak':[[0,.35,0],[1,.6,180],[.62,0,90],[.36,1,-90]],
};
export const lightVariants=placements['warm-veil'].length;

export function lightPlacement(kind:LightKind,variant=0){
 const options=placements[kind];
 const [x,y,angle]=options[variant%options.length]??options[0]!;
 return {x,y,angle};
}

/** Four numbers per light for the shader: position, angle in radians, and one free slot. */
export function lightUniform(kind:LightKind,{variant,x,y}:LightSettings){
 const fixed=lightPlacement(kind,variant);
 return [x??fixed.x,y??fixed.y,fixed.angle*Math.PI/180,0];
}

/** Reads stored settings. A position with one coordinate or outside the frame is not a position. */
export function decodeLight(value:Record<string,unknown>):LightSettings{
 const {variant,x,y}=value;
 const inside=(coordinate:unknown):coordinate is number=>finite(coordinate)&&coordinate>=0&&coordinate<=1;
 return {
  ...(finite(variant)&&variant>=0?{variant:Math.floor(Math.min(variant,1000))}:{}),
  ...(inside(x)&&inside(y)?{x,y}:{}),
 };
}
