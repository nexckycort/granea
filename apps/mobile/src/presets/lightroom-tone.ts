import type {Triple} from '../editor/develop';
import {balanceTables,tableAt,toneTables,type ToneTable} from './lightroom-tables';

type Curve=(x:number)=>number;
export type BasicTone=Record<'exposure'|'contrast'|'highlights'|'shadows'|'whites'|'blacks',number>;

const nodes=16;
/** The table's shift at `amount` for any input, as a share of full scale. */
export function toneShift(table:ToneTable,amount:number):Curve{
 const shift=tableAt(table,amount);
 return x=>{
  const position=Math.min(1,Math.max(0,x))*nodes,index=Math.min(nodes-1,Math.floor(position)),t=position-index;
  return (shift[index]*(1-t)+shift[index+1]*t)/255;
 };
}
const shiftCurve=(table:ToneTable,amount:number):Curve=>{
 const shift=toneShift(table,amount);
 return x=>Math.min(1,Math.max(0,x+shift(x)));
};

const measuredStops=2;

/** Lightroom's basic tone sliders as one curve, applied in Lightroom's order before the parametric and point curves. */
export function basicToneCurve(values:BasicTone):Curve|undefined{
 const stages:Curve[]=[];
 // Beyond the measured two stops the table is reapplied, which keeps Lightroom's doubling better than scaling it.
 for(let left=Math.min(5,Math.abs(values.exposure));left>0;left-=measuredStops)
  stages.push(shiftCurve(toneTables.exposure,Math.sign(values.exposure)*Math.min(measuredStops,left)));
 for(const key of ['contrast','highlights','shadows','whites','blacks'] as const)
  if(values[key])stages.push(shiftCurve(toneTables[key],values[key]));
 return stages.length?x=>stages.reduce((value,stage)=>stage(value),x):undefined;
}

/** Temperature and tint as linear ProPhoto gains, none below one. */
export function whiteBalanceGains(temperature:number,tint:number):Triple|undefined{
 if(!temperature&&!tint)return undefined;
 const warm=tableAt(balanceTables.temperature,temperature),green=tableAt(balanceTables.tint,tint);
 const log=[0,1,2].map(channel=>warm[channel]+green[channel]),lift=warm[3]+green[3]-Math.min(...log);
 return log.map(value=>Math.round(Math.exp(value+lift)*1e4)/1e4) as Triple;
}
