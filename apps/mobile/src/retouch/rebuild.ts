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
 const near=[0,1,-1,coarse.cols,-coarse.cols];
 if(!await polish(field,copyable(outside),labels,shifts,(p,label)=>near.some(step=>map.labels[parent(p)+step]===label),cancelled,turns))return;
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

/**
 * Moves the borders between copies cell by cell to where the finer grid hides them best. False when it
 * was cancelled.
 */
async function polish(field:Field,valid:Uint8Array,labels:Int16Array,shifts:Shift[],allowed:(p:number,label:number)=>boolean,cancelled:()=>boolean,turns:Turns){
 const {cols,hole}=field;
 const rounded=shifts.map(({x,y})=>({x:Math.round(x),y:Math.round(y)}));
 const {place,seam}=seamCosts(field,createFeatures(field),valid,rounded);
 const cells=cellsOf(hole),steps=[1,-1,cols,-cols];
 for(let pass=0;pass<6;pass++){
  let changed=0;
  for(let i=0;i<cells.length;i++){
   if(i%64===0&&turns.due()){await turns.rest();if(cancelled())return false;}
   const p=cells[i],own=labels[p];
   // Cells away from the borders have nothing to change to.
   if(settled(labels[p+1],own)&&settled(labels[p-1],own)&&settled(labels[p+cols],own)&&settled(labels[p-cols],own))continue;
   const near=steps.map(step=>labels[p+step]??-1);
   const cost=(label:number)=>near.reduce((sum,other,side)=>other<0?sum:sum+seam(p,p+steps[side],label,other),place(p,label));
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
