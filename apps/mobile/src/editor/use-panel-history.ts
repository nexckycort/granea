import {useCallback,useReducer,useRef} from 'react';
import type {Edit} from './model';
import {panelHistory,startPanel} from './panel-history';

export function usePanelHistory(initial:Edit){
 const [draft,dispatch]=useReducer(panelHistory,initial,startPanel);
 const gesture=useRef<number|null>(null);
 const sequence=useRef(0);
 const update=useCallback((update:(edit:Edit)=>Edit)=>{
  dispatch({type:'change',update,gesture:gesture.current});
 },[]);
 const end=()=>{gesture.current=null;};
 return {
  edit:draft.edit,update,
  reset:(edit:Edit)=>{end();dispatch({type:'reset',edit});},
  undo:()=>{end();dispatch({type:'undo'});},redo:()=>{end();dispatch({type:'redo'});},
  canUndo:draft.past.length>0,canRedo:draft.future.length>0,
  touches:{
   onStartShouldSetResponderCapture:()=>{gesture.current=++sequence.current;return false;},
   onTouchEnd:end,onTouchCancel:end,
  },
 };
}
