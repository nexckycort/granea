import {grids,ratios,recap,templateBoard,templates,type Board} from './composition';
import {gridBoard} from './designs';

export function templateParams(board:Board){
 const grid=board.layouts?.[0];
 return {ratio:board.ratio,design:String(grid?.design??board.design),kind:grid?'grid':'template'};
}

export type TemplateRoute={projectId?:string;reuse?:string;ids?:string;recap?:string;ratio?:string;design?:string;kind?:string};
export function routedBoard(params:TemplateRoute){
 if(params.recap)return templateBoard(recap,'4:5');
 const ratio=ratios.find(value=>value===params.ratio);
 const index=Number(params.design);
 if(!ratio||!Number.isInteger(index)||index<0)return;
 if(params.kind==='grid'&&index<grids(4).length)return gridBoard(4,ratio,index);
 if(params.kind==='template'&&index<templates.length)return templateBoard(index,ratio);
}
