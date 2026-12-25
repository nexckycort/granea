export type Scale={min:number;max:number;step:number};
export const tickGap=10;
/** How many ticks lie between two long ones, and how far one accessibility action moves. */
const majorEvery=5;

const inside=(value:number,{min,max}:Scale)=>Math.min(max,Math.max(min,value));
export const rulerOffset=(value:number,scale:Scale)=>(inside(value,scale)-scale.min)/scale.step*tickGap;
export const rulerValue=(offset:number,scale:Scale)=>inside(scale.min+Math.round(offset/tickGap)*scale.step,scale);
export const rulerStep=(value:number,direction:1|-1,scale:Scale)=>
 rulerValue(rulerOffset(value,scale)+direction*majorEvery*tickGap,scale);
export const rulerTicks=({min,max,step}:Scale)=>Array.from({length:Math.round((max-min)/step)+1},(_,index)=>({
 value:min+index*step,x:index*tickGap,major:index%majorEvery===0,
}));
