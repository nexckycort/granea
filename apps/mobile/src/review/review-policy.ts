import {finite,isObject} from '../lib/validate';

const day=24*60*60*1000;
/** Successful exports in a row, over more than one day, before the store may be asked for its dialog. */
const neededExports=5;
const neededTime=day;
/** Apple shows its dialog at most three times a year, and asking more often only bothers people. */
const cooldown=120*day;

export type ReviewState={
 /** Successful exports since the last failure or request. */
 exports:number;
 /** Time of the first successful export since the last request. */
 since?:number;
 asked?:{time:number;version:string};
};
export const noExports:ReviewState={exports:0};

/** A failure starts the count again, so nobody is asked right after something went wrong. */
export function countExport(state:ReviewState,saved:boolean,now:number):ReviewState{
 return saved?{...state,exports:state.exports+1,since:state.since??now}:{...state,exports:0};
}

export function shouldAsk({exports,since,asked}:ReviewState,version:string,now:number){
 if(!version||exports<neededExports||since===undefined||now-since<neededTime)return false;
 return !asked||(asked.version!==version&&now-asked.time>=cooldown);
}

/** The stores never tell whether their dialog was shown, so every request counts. */
export const asked=(version:string,now:number):ReviewState=>({exports:0,asked:{time:now,version}});

/** Times in the future come from a clock that was wrong. They count as now, which waits longer instead of never. */
export function decodeReview(value:unknown,now:number):ReviewState{
 if(!isObject(value))return noExports;
 const time=(stored:unknown)=>finite(stored)&&stored>0?Math.min(stored,now):undefined;
 const since=time(value.since);
 const last=isObject(value.asked)?value.asked:{};
 const lastTime=time(last.time);
 return {
  exports:finite(value.exports)?Math.max(0,Math.floor(value.exports)):0,
  ...(since===undefined?{}:{since}),
  ...(lastTime===undefined?{}:{asked:{time:lastTime,version:typeof last.version==='string'?last.version:''}}),
 };
}
