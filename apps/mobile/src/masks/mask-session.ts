import {isShape,type MaskArea} from './mask-model';

/** How the masks panel is being used. None of it is saved with the edit. */
export type MaskSession={selected:string|undefined;adding:boolean;brush:'off'|'add'|'remove';overlay:boolean;size:number};
export type MaskAction=
 | {type:'adding';open:boolean}
 | {type:'created';id:string;area:MaskArea}
 | {type:'select';id:string}
 | {type:'brush';brush:MaskSession['brush']}
 | {type:'overlay';visible:boolean}
 | {type:'tone'}
 | {type:'size';size:number}
 | {type:'close'};

export const startSession:MaskSession={selected:undefined,adding:false,brush:'off',overlay:false,size:.08};

export function maskSession(state:MaskSession,action:MaskAction):MaskSession{
 switch(action.type){
  case 'adding':return {...state,adding:action.open,brush:'off'};
  // Shapes are drawn as an outline. Other areas only show in the photo while they are tinted.
  case 'created':return {...state,selected:action.id,adding:false,overlay:!isShape(action.area),brush:action.area.kind==='Pintada'?'add':'off'};
  case 'select':return action.id===state.selected&&!state.adding?state:{...state,selected:action.id,adding:false,brush:'off'};
  case 'brush':return {...state,brush:action.brush,overlay:action.brush==='off'?state.overlay:true};
  case 'overlay':return {...state,overlay:action.visible};
  // The tint hides the very change a slider makes.
  case 'tone':return state.overlay?{...state,overlay:false}:state;
  case 'size':return {...state,size:action.size};
  case 'close':return {...startSession,selected:state.selected,size:state.size};
 }
}
