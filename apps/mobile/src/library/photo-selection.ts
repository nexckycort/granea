import type {Panel} from '../editor/editor-categories';
import type {Recipe} from '../editor/model';

export type PhotoSelection =
 | {kind:'browse'}
 | {kind:'tool';panel:NonNullable<Panel>}
 | {kind:'batch';ids:string[];recipe:Recipe|null};

type Action =
 | {type:'finish'}
 | {type:'tool';panel:NonNullable<Panel>}
 | {type:'start';recipe?:Recipe}
 | {type:'toggle';id:string}
 | {type:'replace';ids:string[]|((previous:string[])=>string[])};

export function photoSelection(state:PhotoSelection,action:Action):PhotoSelection{
 switch(action.type){
  case 'finish':return {kind:'browse'};
  case 'tool':return {kind:'tool',panel:action.panel};
  case 'start':return {kind:'batch',ids:[],recipe:action.recipe??null};
  case 'replace':return state.kind==='batch'?{...state,ids:typeof action.ids==='function'?action.ids(state.ids):action.ids}:state;
  case 'toggle':{
   const {id}=action;
   if(state.kind!=='batch')return {kind:'batch',ids:[id],recipe:null};
   const ids=state.ids.includes(id)?state.ids.filter(value=>value!==id):[...state.ids,id];
   return {...state,ids};
  }
 }
}
