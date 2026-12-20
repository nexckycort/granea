import type {Triple} from './develop';

type Curve=(x:number)=>number;

/**
 * Lightroom Classic and Mobile renders of the basic tone sliders on a JPEG, as the change in output over 17 evenly spaced
 * inputs, in 1/255 steps. Each pair is measured at `at` and at `-at`.
 */
const tables={
 exposure:{at:1,up:[0,14,22,32,40,46,50,53,54,54,50,51,45,34,22,11,0],down:[0,-8,-14,-21,-26,-32,-36,-41,-44,-49,-52,-57,-57,-60,-62,-65,-67]},
 contrast:{at:60,up:[0,-10,-14,-17,-21,-18,-17,-12,-8,-3,2,8,14,10,7,3,0],down:[0,10,12,15,18,15,13,10,7,3,-2,-7,-12,-9,-6,-3,0]},
 highlights:{at:60,up:[0,0,0,1,2,4,5,8,13,12,14,14,15,11,7,4,0],down:[0,0,-1,-2,-3,-4,-5,-6,-9,-10,-11,-13,-12,-9,-6,-3,0]},
 shadows:{at:60,up:[0,8,9,7,4,5,3,5,2,3,2,2,0,0,0,0,0],down:[0,-6,-8,-7,-4,-4,-4,-3,-2,-2,-1,-2,-1,-1,0,0,0]},
 whites:{at:60,up:[0,1,2,6,9,23,31,42,47,54,56,63,61,46,30,15,0],down:[0,0,-1,-2,-3,-3,-5,-5,-7,-7,-9,-9,-11,-14,-18,-21,-25]},
 blacks:{at:60,up:[0,6,8,10,10,12,12,13,12,13,10,12,8,6,4,2,0],down:[0,-18,-25,-23,-20,-15,-14,-11,-10,-9,-7,-6,-5,-4,-2,-1,0]},
};
export type BasicTone=Record<keyof typeof tables,number>;

/**
 * Linear ProPhoto channel gains Lightroom applies to a JPEG at +50 and -50 temperature and tint. Like raw white balance,
 * the smallest gain stays near one, so warming or cooling also brightens.
 */
const balanceGains={
 temperature:{up:[2.367,1.953,1.03],down:[1.187,1.233,2.88]},
 tint:{up:[1.22,.994,1.513],down:[1.156,1.454,1.022]},
};

const nodes=16;
const sample=(table:readonly number[],x:number)=>{
 const position=Math.min(1,Math.max(0,x))*nodes,index=Math.min(nodes-1,Math.floor(position)),t=position-index;
 return (table[index]*(1-t)+table[index+1]*t)/255;
};
const shift=(table:readonly number[],scale:number):Curve=>x=>Math.min(1,Math.max(0,x+sample(table,x)*scale));

/** Lightroom's basic tone sliders as one curve, applied in Lightroom's order before the parametric and point curves. */
export function basicToneCurve(values:BasicTone):Curve|undefined{
 const stages:Curve[]=[];
 const exposure=values.exposure,stops=Math.min(5,Math.abs(exposure));
 const exposureTable=exposure>0?tables.exposure.up:tables.exposure.down;
 // Each measured stop is reapplied for the next one, which matches Lightroom's doubling better than scaling one table.
 for(let index=0;index<Math.floor(stops);index++)stages.push(shift(exposureTable,1));
 if(stops%1)stages.push(shift(exposureTable,stops%1));
 for(const key of ['contrast','highlights','shadows','whites','blacks'] as const){
  const value=values[key],table=tables[key];
  if(value)stages.push(shift(value>0?table.up:table.down,Math.abs(value)/table.at));
 }
 return stages.length?x=>stages.reduce((value,stage)=>stage(value),x):undefined;
}

/**
 * Temperature and tint as linear ProPhoto gains. Lightroom's response grows with the square of the slider up to the
 * measured ±50, which matches real presets far better than a geometric blend, and continues at that slope beyond.
 */
export function whiteBalanceGains(temperature:number,tint:number):Triple|undefined{
 if(!temperature&&!tint)return undefined;
 const reach=(value:number)=>{const share=Math.abs(value)/50;return share<=1?share*share:2*share-1;};
 const gain=(table:{up:number[];down:number[]},value:number,channel:number)=>(value>0?table.up:table.down)[channel]**reach(value);
 return [0,1,2].map(channel=>Math.round(gain(balanceGains.temperature,temperature,channel)*gain(balanceGains.tint,tint,channel)*1e4)/1e4) as Triple;
}
