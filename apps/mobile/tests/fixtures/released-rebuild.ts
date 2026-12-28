// Frozen copy of the object eraser released before its search was made faster. Tests compare against it, so never change it.
import type {Offsets} from '../../src/retouch/erase';
import {cellsOf,distanceInside,holeBounds,shrinkField,type Field} from '../../src/retouch/field';
import {assignShifts,copyable,featuresOf,pause,seamCosts,type Shift} from './released-shifts';

/** RGBA copy of the same area with `scale` pixels per cell, used to line up copies between cells. */
export type Detail={pixels:Uint8Array;cols:number;rows:number;scale:number};

/** Longest side of the hole, in cells, where displacements are chosen. */
const coarseEdge=44;
/** Difference from which two places are simply not the same thing. */
const mismatch=45;
/**
 * Rebuilds a hole from few large displaced copies of its surroundings. Undefined when parts of the
 * hole are out of reach of every displacement.
 */
export async function rebuildHole(field:Field,detail:Detail,cancelled:()=>boolean):Promise<Offsets|undefined>{
 let coarse=field,factor=1;
 while(longestSide(coarse)>coarseEdge){coarse=shrinkField(coarse);factor*=2;}
 const map=await assignShifts(coarse,cancelled);
 if(!map)return;
 const {cols,hole}=field,cells=cellsOf(hole),labels=new Int16Array(hole.length).fill(-1);
 const parent=(p:number)=>Math.min(coarse.rows-1,(p/cols|0)/factor|0)*coarse.cols+Math.min(coarse.cols-1,p%cols/factor|0);
 for(const p of cells)labels[p]=map.labels[parent(p)];
 const wide=map.shifts.map(({x,y})=>({x:x*factor,y:y*factor}));
 await pause();
 if(cancelled())return;
 const shifts=alignShifts(field,wide,new Set(labels),detail,factor);
 await pause();
 if(cancelled())return;
 // A copy may only grow by one coarse cell, or smooth areas would creep over textured ones.
 const near=[0,1,-1,coarse.cols,-coarse.cols];
 polish(field,labels,shifts,(p,label)=>near.some(step=>map.labels[parent(p)+step]===label));
 const dx=new Float32Array(hole.length),dy=new Float32Array(hole.length);
 for(const p of cells){const shift=shifts[labels[p]];dx[p]=shift.x;dy[p]=shift.y;}
 return {dx,dy};
}
function longestSide(field:Field){
 const bounds=holeBounds(field);
 return bounds?Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)+1:0;
}

/** Moves each copy by less than a coarse cell so lines meet exactly on both sides of the hole. */
function alignShifts({cols,rows,hole}:Field,shifts:Shift[],used:Set<number>,{pixels,cols:width,rows:height,scale}:Detail,factor:number){
 const outside=distanceInside(Uint8Array.from(hole,value=>value?0:1),cols,rows);
 const light=(i:number)=>pixels[i*4]*.3+pixels[i*4+1]*.59+pixels[i*4+2]*.11;
 const across=(i:number)=>light(i+1)-light(i-1),down=(i:number)=>light(i+width)-light(i-width);
 const ring:{x:number;y:number;h:number;v:number;light:number;slope:number}[]=[];
 for(let p=0;p<outside.length;p++)if(outside[p]>=2&&outside[p]<=4)for(let n=0;n<scale*scale;n++){
  const x=p%cols*scale+n%scale,y=(p/cols|0)*scale+(n/scale|0);
  if(x<2||y<2||x>=width-2||y>=height-2)continue;
  const i=y*width+x,h=across(i),v=down(i);
  ring.push({x,y,h,v,light:light(i),slope:Math.abs(h)+Math.abs(v)});
 }
 // Edges decide the alignment. Flat areas match anywhere, so they only take part when nothing else does.
 const points=ring.sort((a,b)=>b.slope-a.slope).slice(0,Math.ceil(ring.length*.3));
 const step=Math.max(1,points.length/260),sample=Array.from({length:Math.floor(points.length/step)},(_,i)=>points[Math.floor(i*step)]);
 return shifts.map((shift,label)=>{
  if(!used.has(label))return shift;
  const reach=factor*scale,baseX=shift.x*scale,baseY=shift.y*scale;
  let best=shift,least=Infinity;
  for(let oy=-reach;oy<=reach;oy++)for(let ox=-reach;ox<=reach;ox++){
   let sum=(Math.abs(ox)+Math.abs(oy))/reach*sample.length*.15;
   for(let i=0;i<sample.length&&sum<least;i++){
    const point=sample[i],x=point.x+baseX+ox,y=point.y+baseY+oy;
    if(x<1||y<1||x>=width-1||y>=height-1){sum+=mismatch;continue;}
    const at=y*width+x;
    sum+=Math.min(mismatch,Math.abs(across(at)-point.h)+Math.abs(down(at)-point.v)+Math.abs(light(at)-point.light)*.3);
   }
   if(sum<least){least=sum;best={x:(baseX+ox)/scale,y:(baseY+oy)/scale};}
  }
  return best;
 });
}

/** Moves the borders between copies cell by cell to where the finer grid hides them best. */
function polish(field:Field,labels:Int16Array,shifts:Shift[],allowed:(p:number,label:number)=>boolean){
 const {cols,hole}=field;
 const rounded=shifts.map(({x,y})=>({x:Math.round(x),y:Math.round(y)}));
 const {place,seam}=seamCosts(field,featuresOf(field),copyable(field),rounded);
 const cells=cellsOf(hole),steps=[1,-1,cols,-cols];
 for(let pass=0;pass<6;pass++){
  let changed=0;
  for(const p of cells){
   const near=steps.map(step=>labels[p+step]??-1);
   const cost=(label:number)=>near.reduce((sum,other,i)=>other<0?sum:sum+seam(p,p+steps[i],label,other),place(p,label));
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
}
