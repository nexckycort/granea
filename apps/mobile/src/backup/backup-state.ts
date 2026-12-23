import type {Manifest} from './manifest';

/** `saving` cannot be cancelled: the files are already taking their place. */
export type Step='preparing'|'copying'|'extracting'|'comparing'|'saving';
export type BackupState=
 |{kind:'idle'}
 |{kind:'found';uri:string;manifest:Manifest}
 |{kind:'running';step:Step;fraction:number};
export type BackupAction=
 |{type:'run'}
 |{type:'step';step:Step;fraction?:number}
 |{type:'found';uri:string;manifest:Manifest}
 |{type:'end'};

export function backupState(state:BackupState,action:BackupAction):BackupState{
 switch(action.type){
  case 'run':return {kind:'running',step:'preparing',fraction:0};
  // Progress can arrive after the work it belongs to has ended.
  case 'step':return state.kind==='running'?{...state,step:action.step,fraction:Math.min(1,Math.max(0,action.fraction??0))}:state;
  case 'found':return {kind:'found',uri:action.uri,manifest:action.manifest};
  case 'end':return {kind:'idle'};
 }
}
export const canCancel=(state:BackupState)=>state.kind==='running'&&state.step!=='saving';
