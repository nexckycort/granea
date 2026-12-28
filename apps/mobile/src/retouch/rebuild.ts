import type {Offsets} from './erase';
import {cellsOf,distanceOutside,holeBounds,shrinkField,type Field} from './field';
import {alignShifts,type Detail} from './align';
import {copyable,createFeatures,seamCosts,type Shift} from './seams';
import {assignShifts} from './shifts';
import {createTurns,type Turns} from './turns';

/** Longest side of the hole, in cells, where displacements are chosen. */
const coarseEdge=44;
/**
 * Rebuilds a hole from few large displaced copies of its surroundings. Undefined when parts of the
 * hole are out of reach of every displacement.
 */
export async function rebuildHole(field:Field,detail:Detail,cancelled:()=>boolean):Promise<Offsets|undefined>{
 const turns=createTurns();
 let coarse=field,factor=1;
 while(longestSide(coarse)>coarseEdge){coarse=shrinkField(coarse);factor*=2;}
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const map=await assignShifts(coarse,cancelled,turns);
 if(!map)return;
 const {cols,hole}=field,cells=cellsOf(hole),labels=new Int16Array(hole.length).fill(-1);
 const parent=(p:number)=>Math.min(coarse.rows-1,(p/cols|0)/factor|0)*coarse.cols+Math.min(coarse.cols-1,p%cols/factor|0);
 for(const p of cells)labels[p]=map.labels[parent(p)];
 const wide=map.shifts.map(({x,y})=>({x:x*factor,y:y*factor}));
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const outside=distanceOutside(field),shifts=await alignShifts(cols,outside,wide,new Set(labels),detail,factor,cancelled,turns);
 if(!shifts)return;
 // A copy may only grow by one coarse cell, or smooth areas would creep over textured ones.
 if(!await polish(field,copyable(outside),labels,shifts,(p,label)=>{
  const at=parent(p);
  if(map.labels[at]===label)return true;
  for(let side=0;side<4;side++)if(map.labels[neighbor(at,coarse.cols,side)]===label)return true;
  return false;
 },cancelled,turns))return;
 const dx=new Float32Array(hole.length),dy=new Float32Array(hole.length);
 for(const p of cells){const shift=shifts[labels[p]];dx[p]=shift.x;dy[p]=shift.y;}
 return {dx,dy};
}
function longestSide(field:Field){
 const bounds=holeBounds(field);
 return bounds?Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)+1:0;
}

/** Tells a neighbour with the same copy, or without any, from one that could be extended. */
const settled=(other:number|undefined,own:number)=>other===own||other===undefined||other<0;

/** Adjacent cells in the field. The end of a row never touches the start of the next. */
export function neighbor(p:number,cols:number,side:number){
 switch(side){
  case 0:return (p+1)%cols===0?-1:p+1;
  case 1:return p%cols===0?-1:p-1;
  case 2:return p+cols;
  default:return p-cols;
 }
}

/**
 * Moves the borders between copies cell by cell to where the finer grid hides them best. False when it
 * was cancelled.
 */
async function polish(field:Field,valid:Uint8Array,labels:Int16Array,shifts:Shift[],allowed:(p:number,label:number)=>boolean,cancelled:()=>boolean,turns:Turns){
 const {cols,hole}=field;
 const rounded=shifts.map(({x,y})=>({x:Math.round(x),y:Math.round(y)}));
 const {place,seam}=seamCosts(field,createFeatures(field),valid,rounded);
 const cells=cellsOf(hole),adjacent=new Int32Array(4),near=new Int16Array(4);
 for(let pass=0;pass<6;pass++){
  let changed=0;
  for(let i=0;i<cells.length;i++){
   if(i%64===0&&turns.due()){await turns.rest();if(cancelled())return false;}
   const p=cells[i],own=labels[p];
   // Cells away from the borders have nothing to change to.
   if(settled(labels[neighbor(p,cols,0)],own)&&settled(labels[neighbor(p,cols,1)],own)&&settled(labels[p+cols],own)&&settled(labels[p-cols],own))continue;
   for(let side=0;side<4;side++){
    adjacent[side]=neighbor(p,cols,side);
    near[side]=labels[adjacent[side]]??-1;
   }
   const cost=(label:number)=>near.reduce((sum,other,i)=>other<0?sum:sum+seam(p,adjacent[i],label,other),place(p,label));
   let least=-1;
   for(const label of near){
    if(label<0||label===labels[p]||!allowed(p,label))continue;
    if(least<0)least=cost(labels[p]);
    const value=cost(label);
    if(value<least){least=value;labels[p]=label;changed++;}
   }
  }
  if(!changed)break;
 }
 return true;
}
