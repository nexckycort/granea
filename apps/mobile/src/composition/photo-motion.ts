export type PhotoMotion={speed:number;smoothness:number;phase:number;direction:number;strength:number};
export const defaultMotion:PhotoMotion={speed:1,smoothness:20,phase:0,direction:0,strength:35};

export function validateMotion(value:unknown):PhotoMotion{
 if(!value||typeof value!=='object')return defaultMotion;
 const input=value as Partial<PhotoMotion>;
 const bounded=(value:unknown,min:number,max:number,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
 return {
  speed:bounded(input.speed,.2,4,defaultMotion.speed),
  smoothness:bounded(input.smoothness,0,100,defaultMotion.smoothness),
  phase:bounded(input.phase,0,1,defaultMotion.phase),
  direction:bounded(input.direction,-180,180,defaultMotion.direction),
  strength:bounded(input.strength,0,100,defaultMotion.strength),
 };
}

export function wiggleMix(phase:number,smoothness:number){
 const swing=Math.cos(phase*Math.PI*2);
 if(smoothness===0)return swing>=0?0:1;
 return Math.max(0,Math.min(1,.5-swing*50/smoothness));
}
