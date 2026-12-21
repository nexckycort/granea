import type {Edit} from './model';

export function startPanel(edit:Edit){
 return {edit,past:[] as Edit[],future:[] as Edit[],gesture:null as number|null};
}

type Draft=ReturnType<typeof startPanel>;
type Action=
 | {type:'change';update:(edit:Edit)=>Edit;gesture:number|null}
 | {type:'reset';edit:Edit}
 | {type:'undo'|'redo'};

export function panelHistory(state:Draft,action:Action):Draft{
 const {edit,past,future}=state;
 switch(action.type){
  case 'reset':return startPanel(action.edit);
  case 'change':{
   const next=action.update(edit);
   if(next===edit)return state;
   const continuing=action.gesture!==null&&action.gesture===state.gesture;
   return {edit:next,past:continuing?past:[...past.slice(-49),edit],future:[],gesture:action.gesture};
  }
  case 'undo':{
   const previous=past.at(-1);
   return previous?{edit:previous,past:past.slice(0,-1),future:[edit,...future],gesture:null}:state;
  }
  case 'redo':{
   const [next,...rest]=future;
   return next?{edit:next,past:[...past,edit],future:rest,gesture:null}:state;
  }
 }
}
