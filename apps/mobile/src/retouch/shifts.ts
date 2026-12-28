import {createCut} from './cut';
import {cellsOf,distanceOutside,type Field} from './field';
import {compare,findShifts,type Comparison} from './find-shifts';
import {channels,copyable,createFeatures,forbidden,gap,maxGap,seamCost,seamCosts,type Shift} from './seams';
import {createTurns,type Turns} from './turns';

export type ShiftMap={shifts:Shift[];labels:Int16Array};

/** Average color around a cell and how much the light varies there, worked out by `read` for the cells in use. */
function createAppearance({cols,rows,rgb,hole}:Field){
 const values=new Float32Array(cols*rows*4),known=new Uint8Array(cols*rows);
 function read(i:number){
  if(known[i])return;
  known[i]=1;
  const x=i%cols,y=i/cols|0,left=Math.max(0,x-2),right=Math.min(cols-1,x+2),bottom=Math.min(rows-1,y+2);
  let r=0,g=0,b=0,squares=0,count=0;
  for(let ny=Math.max(0,y-2);ny<=bottom;ny++)for(let nx=left;nx<=right;nx++){
   const n=ny*cols+nx;
   if(hole[n])continue;
   const green=rgb[n*3+1];
   r+=rgb[n*3];g+=green;b+=rgb[n*3+2];squares+=green*green;count++;
  }
  if(!count)return;
  values[i*4]=r/count;values[i*4+1]=g/count;values[i*4+2]=b/count;
  values[i*4+3]=Math.sqrt(Math.max(0,squares/count-(g/count)**2))*2;
 }
 return {values,read};
}

const misfitCost=50,block=4;
/** Average of the values that were found, by the weights that start at `row`. Few values count as zeros. */
function average(weights:Float64Array,row:number,seen:number[],found:number[]){
 let sum=0,total=.5;
 for(let k=0;k<seen.length;k++){const weight=weights[row+seen[k]];sum+=weight*found[k];total+=weight;}
 return sum/total;
}
/** Weight of each sample for the part of the hole around a place: 1 for the nearest one, and less with distance. */
function writeWeights(output:Float64Array,row:number,samples:number[],cols:number,x:number,y:number,reach:number){
 let nearest=Infinity;
 for(let i=0;i<samples.length;i++){
  const distance=output[row+i]=Math.hypot(samples[i]%cols-x,(samples[i]/cols|0)-y);
  if(distance<nearest)nearest=distance;
 }
 for(let i=0;i<samples.length;i++)output[row+i]=Math.exp((nearest-output[row+i])/reach);
}
/**
 * Cost of using each displacement in each part of the hole, by how different it looks from the
 * surroundings nearest to that part, even if nothing lines up. Without it, a smooth sky would hide its own seams in the middle of a cliff.
 * Undefined when it was cancelled.
 */
async function misfits(field:Field,{samples,homes,source,step}:Comparison,cancelled:()=>boolean,turns:Turns){
 const {cols,rows,hole}=field,{values:look,read}=createAppearance(field),count=samples.length;
 const wide=Math.ceil(cols/block),reach=Math.sqrt(cellsOf(hole).length)*.3+1;
 const used=new Uint8Array(wide*Math.ceil(rows/block));
 for(const p of cellsOf(hole))used[((p/cols|0)/block|0)*wide+(p%cols/block|0)]=1;
 const places=cellsOf(used),near=new Float64Array(places.length*count),parts=new Int32Array(used.length);
 if(turns.due()){await turns.rest();if(cancelled())return;}
 for(let part=0;part<places.length;part++){
  const b=places[part];
  parts[b]=part;
  const x=(b%wide+.5)*block,y=((b/wide|0)+.5)*block;
  writeWeights(near,part*count,samples,cols,x,y,reach);
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 return (shift:Shift)=>{
  const jump=step(shift),seen:number[]=[],found:number[]=[],output=new Float32Array(used.length).fill(-1);
  for(let i=0;i<count;i++){
   const cell=source[homes[i]+jump],from=cell*4,to=samples[i]*4;
   if(cell<0)continue;
   read(cell);read(samples[i]);
   let sum=0;
   for(let c=0;c<4;c++){const d=look[to+c]-look[from+c];sum+=d*d;}
   seen.push(i);found.push(Math.exp(-sum/2200));
  }
  return (p:number)=>{
   const b=((p/cols|0)/block|0)*wide+(p%cols/block|0);
   if(output[b]>=0)return output[b];
   return output[b]=(1-average(near,parts[b]*count,seen,found))*misfitCost;
  };
 };
}

/** Pairs of hole cells that touch, by their position in `cells`: each with the one to its right, then the one below. */
function pairsOf({cols,hole}:Field,cells:number[]){
 const index=new Int32Array(hole.length),pairs:number[]=[];
 cells.forEach((p,i)=>{index[p]=i;});
 cells.forEach((p,i)=>{
  if((p+1)%cols&&hole[p+1])pairs.push(i,index[p+1]);
  if(p+cols<hole.length&&hole[p+cols])pairs.push(i,index[p+cols]);
 });
 return Int32Array.from(pairs);
}

/** Where each displacement copies each cell from, as a place in the table of features, or -1 beyond the photo. */
function originsOf({cols,rows}:Field,cells:number[],shifts:Shift[]){
 const output=new Int32Array(cells.length*shifts.length);
 let at=0;
 for(const shift of shifts)for(const p of cells){
  const x=p%cols+shift.x,y=(p/cols|0)+shift.y;
  output[at++]=x>=0&&y>=0&&x<cols&&y<rows?(y*cols+x)*channels:-1;
 }
 return output;
}

type Costs={unary:Float32Array;origins:Int32Array;values:Float32Array;pairs:Int32Array;chosen:Int16Array};
/** How different two copies of the same cell look, by where they come from. */
const between=(values:Float32Array,a:number,b:number)=>a<0||b<0?maxGap:Math.min(maxGap,gap(values,a,b));
type Cut=ReturnType<typeof createCut>;
/**
 * Writes the choice between keeping each displacement and changing to `label`: in `keep` what each cell
 * pays for staying, and in the cut what two neighbours pay for parting. `moving` is only working space.
 */
function pose(label:number,{unary,origins,values,pairs,chosen}:Costs,{link}:Cut,keep:Float32Array,moving:Float64Array){
 const count=chosen.length,own=label*count;
 for(let i=0;i<count;i++){
  const row=chosen[i]*count+i;
  keep[i]=unary[row];
  moving[i]=row===own+i?0:between(values,origins[row],origins[own+i]);
 }
 for(let k=0;k<pairs.length;k+=2){
  const i=pairs[k],j=pairs[k+1],a=chosen[i],b=chosen[j];
  let both=0,iKeeps:number,jKeeps:number;
  if(a===b){
   // Most pairs already share a displacement, and have no seam unless only one of them moves.
   if(a===label)continue;
   iKeeps=jKeeps=seamCost+moving[i]+moving[j];
  }else{
   const ia=origins[a*count+i],ib=origins[b*count+i],ja=origins[a*count+j],jb=origins[b*count+j];
   both=seamCost+between(values,ia,ib)+between(values,ja,jb);
   iKeeps=a===label?0:seamCost+moving[i]+between(values,ja,origins[own+j]);
   jKeeps=b===label?0:seamCost+between(values,origins[own+i],ib)+moving[j];
  }
  // Pair costs written as one-sided costs plus a single link between the two cells.
  keep[i]+=iKeeps;keep[j]+=both-iKeeps;
  const cost=iKeeps+jKeeps-both;
  if(cost>0)link(j,i,cost,0);
 }
}
/**
 * Lets every cell that gains from it change to one displacement, all at once, and returns how many did.
 * It is not part of the asynchronous function because Hermes reads the variables of those more slowly.
 */
function expand(label:number,costs:Costs,cut:Cut,keep:Float32Array,moving:Float64Array){
 const {unary,chosen}=costs,count=chosen.length,own=label*count;
 let changed=0;
 cut.clear();
 pose(label,costs,cut,keep,moving);
 for(let i=0;i<count;i++)cut.node(i,keep[i],unary[own+i]);
 cut.solve();
 for(let i=0;i<count;i++)if(chosen[i]!==label&&!cut.isSource(i)&&unary[own+i]<forbidden){chosen[i]=label;changed++;}
 return changed;
}

/** Chooses one displacement per hole cell so the seams between copies are hidden (alpha expansion). */
export async function assignShifts(field:Field,cancelled:()=>boolean,turns:Turns=createTurns()):Promise<ShiftMap|undefined>{
 const {hole}=field,cells=cellsOf(hole),count=cells.length;
 const features=createFeatures(field),{values}=features,outside=distanceOutside(field),valid=copyable(outside);
 for(let p=0;p<hole.length;p++)features.read(p);
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const comparison=compare(field,values,outside,valid),shifts=await findShifts(field,comparison,cancelled,turns);
 if(!shifts?.length)return;
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const {place}=seamCosts(field,features,valid,shifts),misfitOf=await misfits(field,comparison,cancelled,turns);
 if(!misfitOf)return;
 // Costs of a cell on its own, one run of cells per displacement.
 const unary=new Float32Array(count*shifts.length);
 for(let label=0;label<shifts.length;label++){
  const misfit=misfitOf(shifts[label]);
  for(let i=0;i<count;i++){
   const cost=place(cells[i],label);
   unary[label*count+i]=cost<forbidden?cost+misfit(cells[i]):cost;
  }
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 const chosen=new Int16Array(count);
 for(let i=0;i<count;i++)for(let label=1;label<shifts.length;label++)if(unary[label*count+i]<unary[chosen[i]*count+i])chosen[i]=label;
 const pairs=pairsOf(field,cells),origins=originsOf(field,cells,shifts);
 const cut=createCut(count,pairs.length/2),costs={unary,origins,values,pairs,chosen};
 const keep=new Float32Array(count),moving=new Float64Array(count);
 for(let round=0;round<3;round++){
  let changed=0;
  // Later rounds only settle the borders between the displacements that are still in use.
  const used=new Set(chosen);
  for(let label=0;label<shifts.length;label++){
   if(round&&!used.has(label))continue;
   if(turns.due())await turns.rest();
   if(cancelled())return;
   changed+=expand(label,costs,cut,keep,moving);
  }
  if(changed<count*.01)break;
 }
 const labels=new Int16Array(hole.length).fill(-1);
 cells.forEach((p,i)=>{labels[p]=chosen[i];});
 return {shifts,labels};
}
