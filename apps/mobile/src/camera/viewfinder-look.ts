import type {CameraEffect} from './camera-effect';
export const lightKinds=['warm-veil','soft-burn','orange-glow','faceted-glass','prism','edge-leak'] as const;
export type LightKind=typeof lightKinds[number];
/** `variant` picks one of the placements of a light. `x` and `y` are the brightest point of the framed photo, from 0 to 1. */
export type CameraLight={kind:LightKind;amount:number;variant:number;x?:number;y?:number};
/** What the viewfinder ruler adds to a camera. Without `grain`, the camera keeps the grain of its film. */
export type ViewfinderLook={effect?:CameraEffect;grain?:number;light?:CameraLight};
