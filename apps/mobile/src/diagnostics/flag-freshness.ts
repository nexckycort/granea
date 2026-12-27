/** How long an answer about the flags stands before a return to the foreground asks again. */
export const flagsMaxAge=15*60_000;

/** A clock that went back makes the age unknown, so it counts as stale. */
export function flagsAreStale(answeredAt:number|undefined,now:number){
 if(answeredAt===undefined)return true;
 const age=now-answeredAt;
 return age<0||age>=flagsMaxAge;
}

/** Remembers when Nexo last answered for the flags. The SDK hides failed refreshes, so this reads the responses. */
export function watchFlags(now:()=>number=Date.now){
 let answeredAt:number|undefined;
 return {
  /** Every response passes through here unchanged. */
  passing:(input:unknown,response:Response)=>{
   if(typeof input==='string'&&/\/v1\/flags(?:\?|$)/.test(input)&&(response.status===200||response.status===304))answeredAt=now();
   return response;
  },
  stale:()=>flagsAreStale(answeredAt,now()),
 };
}
