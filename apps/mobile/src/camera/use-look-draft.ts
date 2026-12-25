import {useEffect,useState} from 'react';
import {useLatest} from '../lib/use-latest';
import type {CameraLook} from './analog-camera';
import {createLookDraft,type LookPatch} from './look-draft';

/** The look on the viewfinder, including a ruler value that the camera screen has not stored yet. */
export function useLookDraft(look:CameraLook,change?:(patch:LookPatch)=>void){
 const latest=useLatest(change);
 const [patch,setPatch]=useState<LookPatch>();
 const [draft]=useState(()=>createLookDraft({show:setPatch,commit:value=>latest.current?.(value)}));
 useEffect(()=>()=>draft.flush(),[draft]);
 return {look:patch?{...look,...patch}:look,adjust:(change:LookPatch)=>draft.adjust(change),flush:()=>draft.flush()};
}
