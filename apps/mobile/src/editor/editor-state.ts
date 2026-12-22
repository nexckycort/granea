import type {Edit,Step} from './model';
import type {Panel} from './editor-categories';

export function panelSession(panel:Panel,base:Edit){
 return {panel,base,activity:'idle' as 'idle'|'painting'|'playing'};
}

export type Timeline={history:Step[];redo:Step[]};
export function timeline(history:Step[]):Timeline{return {history,redo:[]};}

export function travel(state:Timeline,direction:'undo'|'redo'):Timeline{
 const {history,redo}=state;
 if(direction==='undo'){
  if(history.length<2)return state;
  return {history:history.slice(0,-1),redo:[history[history.length-1],...redo]};
 }
 if(!redo.length)return state;
 return {history:[...history,redo[0]],redo:redo.slice(1)};
}
