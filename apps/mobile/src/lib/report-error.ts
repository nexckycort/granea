import {PermissionError} from './permission-error';

type Send=(error:unknown,area:string)=>void;
/** A shader that fails can fail on every frame, so the same problem is sent a few times per session at most. */
const maxRepeats=3;
let send:Send|undefined;
const sent=new Map<string,number>();

/** Kept apart from the client so that pure modules can report without loading native code. */
export function sendErrorsTo(next:Send|undefined){send=next;sent.clear();}

/** Reports a failure the app has already handled. Cancelling and denying a permission are not failures. */
export function reportError(area:string,error:unknown){
 if(!send||error instanceof PermissionError||(error instanceof Error&&error.name==='AbortError'))return;
 const key=area+':'+(error instanceof Error?error.message:String(error));
 const times=sent.get(key)??0;
 if(times>=maxRepeats)return;
 sent.set(key,times+1);
 send(error,area);
}
