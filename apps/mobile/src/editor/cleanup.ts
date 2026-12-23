import {bounded,isObject} from '../lib/validate';

/**
 * Corrections of the photo itself, before any look. They have a fixed place in the render instead of being layers, so
 * noise is always removed before sharpening and grain whatever the order the user touched the controls in.
 */
export type Cleanup={
 /** -100 to 100. Negative values add haze. */
 dehaze:number;
 /** 0 to 100. */
 noise:number;
};
export const neutralCleanup:Cleanup={dehaze:0,noise:0};

export const cleanupActive=(value:Cleanup|undefined):value is Cleanup=>!!value&&(value.dehaze!==0||value.noise>0);

/** Neutral settings are left out, so an edit that goes back to zero equals one that never moved. */
const compact=(value:Cleanup)=>cleanupActive(value)?value:undefined;

export const setCleanup=(value:Cleanup|undefined,patch:Partial<Cleanup>)=>compact({...neutralCleanup,...value,...patch});

export function decodeCleanup(value:unknown):Cleanup|undefined{
 if(!isObject(value))return;
 return compact({dehaze:bounded(value.dehaze,-100,100,0),noise:bounded(value.noise,0,100,0)});
}

export const scaleCleanup=(value:Cleanup|undefined,scale:number)=>
 value&&compact({dehaze:value.dehaze*scale,noise:value.noise*scale});
