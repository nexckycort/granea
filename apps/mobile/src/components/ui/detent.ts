export type Stop='rest'|'min'|'max'|null;

/**
 * Pulls a slider onto its resting value when the finger is within 1 % of the range, and names the stop
 * it sits on so the control can tick once on arrival. A resting value at an end of the range needs no
 * pull, because the end already holds the thumb.
 */
export function detent(value:number,min:number,max:number,rest:number):{value:number;stop:Stop}{
 const reach=(max-min)*.01;
 if(rest>min&&rest<max&&Math.abs(value-rest)<=reach)return {value:rest,stop:'rest'};
 if(value<=min)return {value,stop:'min'};
 if(value>=max)return {value,stop:'max'};
 return {value,stop:null};
}
