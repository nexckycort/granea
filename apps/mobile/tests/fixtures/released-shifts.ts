// Frozen copy of the object eraser released before its search was made faster. Tests compare against it, so never change it.
import {cellsOf,distanceInside,type Field} from '../../src/retouch/field';

/**
 * Splits a small graph into two sides at the lowest cost (Dinic's maximum flow). Arrays are reused
 * between runs because every object removal solves it dozens of times. Costs are kept as whole numbers
 * of eighths: with fractions, rounding could keep a flow that is almost zero alive forever.
 */
export function createCut(maxNodes:number,maxLinks:number){
 const count=maxNodes+2,source=maxNodes,sink=maxNodes+1;
 const first=new Int32Array(count),level=new Int32Array(count),cursor=new Int32Array(count);
 const queue=new Int32Array(count),trail=new Int32Array(count);
 const edges=(maxNodes+maxLinks)*2;
 const to=new Int32Array(edges),next=new Int32Array(edges),room=new Int32Array(edges);
 let used=0;
 function join(a:number,b:number,forward:number,back:number){
  to[used]=b;room[used]=Math.round(forward*8);next[used]=first[a];first[a]=used++;
  to[used]=a;room[used]=Math.round(back*8);next[used]=first[b];first[b]=used++;
 }
 function reach(){
  level.fill(-1);
  let head=0,tail=0;
  queue[tail++]=source;level[source]=0;
  while(head<tail){
   const node=queue[head++];
   for(let e=first[node];e>=0;e=next[e])if(room[e]>0&&level[to[e]]<0){level[to[e]]=level[node]+1;queue[tail++]=to[e];}
  }
  return level[sink]>=0;
 }
 /** Follows one path at a time without recursion, which could overflow the stack of Hermes. */
 function push(){
  cursor.set(first);
  let node=source,depth=0;
  for(;;){
   if(node===sink){
    let amount=Infinity,back=0;
    for(let i=0;i<depth;i++)amount=Math.min(amount,room[trail[i]]);
    for(let i=depth-1;i>=0;i--){
     const e=trail[i];
     room[e]-=amount;room[e^1]+=amount;
     if(!room[e])back=i;
    }
    depth=back;node=to[trail[back]^1];
    continue;
   }
   let e=cursor[node];
   while(e>=0&&!(room[e]>0&&level[to[e]]===level[node]+1))e=next[e];
   cursor[node]=e;
   if(e>=0){trail[depth++]=e;node=to[e];continue;}
   if(!depth)return;
   level[node]=-1;
   node=to[trail[--depth]^1];
  }
 }
 return {
  clear(){first.fill(-1);used=0;},
  /** Cost paid when the node ends with the source (`here`) or with the sink (`there`). */
  node(index:number,here:number,there:number){
   if(here>there)join(index,sink,here-there,0);
   else join(source,index,there-here,0);
  },
  /** Cost paid when `a` ends with the source and `b` with the sink, and the opposite. */
  link:join,
  /** After it runs, `isSource` tells the side of each node. */
  solve(){while(reach())push();},
  isSource:(index:number)=>level[index]>=0,
 };
}


/** Displacement from a hole cell to the cell it copies. */
export type Shift={x:number;y:number};
export type ShiftMap={shifts:Shift[];labels:Int16Array};

const channels=5,colorWeight=.6,slopeWeight=4;
/**
 * Color plus the slope of the light. Slopes weigh more because the blend that follows can correct a
 * different tone, but not a broken line or a missing texture.
 */
export function featuresOf({cols,rows,rgb,hole}:Field){
 const output=new Float32Array(cols*rows*channels),soft=new Float32Array(cols*rows);
 // Slopes come from a slightly blurred copy, where a horizon stands out from waves or leaves.
 for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
  let sum=0,count=0;
  if(!hole[i])for(let ny=Math.max(0,y-1);ny<=Math.min(rows-1,y+1);ny++)for(let nx=Math.max(0,x-1);nx<=Math.min(cols-1,x+1);nx++){
   const n=ny*cols+nx;
   if(!hole[n]){sum+=rgb[n*3]*.3+rgb[n*3+1]*.59+rgb[n*3+2]*.11;count++;}
  }
  if(count)soft[i]=sum/count;
 }
 for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
  for(let c=0;c<3;c++)output[i*channels+c]=rgb[i*3+c]*colorWeight;
  if(hole[i])continue;
  const left=x>0&&!hole[i-1]?i-1:i,right=x+1<cols&&!hole[i+1]?i+1:i;
  const up=y>0&&!hole[i-cols]?i-cols:i,down=y+1<rows&&!hole[i+cols]?i+cols:i;
  output[i*channels+3]=(soft[right]-soft[left])*slopeWeight;
  output[i*channels+4]=(soft[down]-soft[up])*slopeWeight;
 }
 return output;
}
const slopeAt=(features:Float32Array,p:number)=>Math.abs(features[p*channels+3])+Math.abs(features[p*channels+4]);
function gap(features:Float32Array,a:number,b:number){
 let sum=0;
 for(let c=0,i=a*channels,j=b*channels;c<channels;c++){const d=features[i+c]-features[j+c];sum+=d*d;}
 return Math.sqrt(sum);
}

/** Average color around each cell and how much the light varies there. */
function appearanceOf({cols,rows,rgb,hole}:Field){
 const output=new Float32Array(cols*rows*4);
 for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
  let r=0,g=0,b=0,squares=0,count=0;
  for(let ny=Math.max(0,y-2);ny<=Math.min(rows-1,y+2);ny++)for(let nx=Math.max(0,x-2);nx<=Math.min(cols-1,x+2);nx++){
   const n=ny*cols+nx;
   if(hole[n])continue;
   r+=rgb[n*3];g+=rgb[n*3+1];b+=rgb[n*3+2];squares+=rgb[n*3+1]**2;count++;
  }
  if(!count)continue;
  output[i*4]=r/count;output[i*4+1]=g/count;output[i*4+2]=b/count;
  output[i*4+3]=Math.sqrt(Math.max(0,squares/count-(g/count)**2))*2;
 }
 return output;
}

/** Cells that can be copied: known, and not touching the hole. */
export function copyable({cols,rows,hole}:Field){
 const around=distanceInside(Uint8Array.from(hole,value=>value?0:1),cols,rows);
 return Uint8Array.from(around,value=>value>1?1:0);
}

const sampleCount=240,shiftCount=32,tolerance=34;
const pick=(from:number[],count:number)=>Array.from({length:Math.min(count,from.length)},(_,i)=>from[Math.floor(i*from.length/Math.min(count,from.length))]);

/** How well a displacement repeats the surroundings of the hole. */
function compare({cols,rows,hole}:Field,features:Float32Array,valid:Uint8Array){
 const outside=distanceInside(Uint8Array.from(hole,value=>value?0:1),cols,rows);
 const ring=cellsOf(Uint8Array.from(outside,value=>value>0&&value<=3?1:0));
 const samples=pick(ring,sampleCount);
 // Lines crossing the hole take few cells of its border, but a broken one is what gives it away.
 const weights=Float32Array.from(samples,p=>1+Math.min(8,slopeAt(features,p)/16));
 const inside=(x:number,y:number)=>x>=0&&y>=0&&x<cols&&y<rows&&valid[y*cols+x]===1;
 return {
  samples,weights,inside,
  /** Zero for different places, and undefined when the copy would come from the hole or beyond the photo. */
  similarity:(sample:number,dx:number,dy:number)=>{
   const x=sample%cols+dx,y=(sample/cols|0)+dy;
   if(!inside(x,y))return;
   const d=gap(features,sample,y*cols+x)/tolerance;
   return d<1?1-d*d:0;
  },
 };
}
type Comparison=ReturnType<typeof compare>;

/**
 * Displacements that repeat what surrounds the hole. Copying along the same few displacements keeps
 * horizons, walls and repeated patterns aligned across it. Each new one is chosen for the part of the
 * surroundings that the previous ones explain worst.
 */
function findShifts({cols,rows,hole}:Field,{samples,weights,inside,similarity}:Comparison):Shift[]{
 const cells=cellsOf(hole),probes=pick(cells,40);
 if(!samples.length||!cells.length)return [];
 const total=weights.reduce((a,b)=>a+b,0);
 function rate(dx:number,dy:number,step:number){
  let covered=0;
  for(const p of probes)if(inside(p%cols+dx,(p/cols|0)+dy))covered++;
  if(!covered)return -1;
  let sum=0,count=0;
  for(let i=0;i<samples.length;i+=step){
   const value=similarity(samples[i],dx,dy);
   if(value!==undefined){sum+=value*weights[i];count+=weights[i];}
  }
  // A copy that fills much of the hole needs fewer seams. One seen from a single side can still fit.
  return sum/Math.max(count,total/step*.3)*(.3+.7*Math.sqrt(covered/probes.length))*(1-.15*Math.abs(dx)/cols-.45*Math.abs(dy)/rows);
 }
 type Rated=Shift&{score:number};
 const rough:Rated[]=[];
 for(let y=1-rows;y<rows;y+=2)for(let x=1-cols;x<cols;x+=2){
  if(Math.abs(x)+Math.abs(y)<3)continue;
  const score=rate(x,y,3);
  if(score>0)rough.push({x,y,score});
 }
 rough.sort((a,b)=>b.score-a.score);
 // One per small block of displacements, so near ones do not crowd out those that cross the hole.
 const blocks=new Set<number>(),options:Rated[]=[];
 for(const {x,y} of rough){
  if(options.length===320)break;
  const block=Math.floor((y+rows)/2)*4096+Math.floor((x+cols)/5);
  if(blocks.has(block))continue;
  blocks.add(block);
  let best:Rated={x,y,score:rate(x,y,1)};
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
   const score=ox||oy?rate(x+ox,y+oy,1):-1;
   if(score>best.score)best={x:x+ox,y:y+oy,score};
  }
  options.push(best);
 }
 const scores=options.map(({x,y})=>Float32Array.from(samples,p=>similarity(p,x,y)??0));
 const covers=options.map(({x,y})=>probes.filter(p=>inside(p%cols+x,(p/cols|0)+y)).length/probes.length);
 const best=new Float32Array(samples.length),taken=new Uint8Array(cells.length),chosen:Shift[]=[];
 const reaches=(p:number,{x,y}:Shift)=>inside(p%cols+x,(p/cols|0)+y);
 const add=(shift:Shift)=>{
  chosen.push({x:shift.x,y:shift.y});
  cells.forEach((p,i)=>{if(reaches(p,shift))taken[i]=1;});
 };
 while(chosen.length<shiftCount){
  let found=-1,most=0;
  options.forEach((option,index)=>{
   if(chosen.some(({x,y})=>Math.abs(x-option.x)+Math.abs(y-option.y)<2))return;
   let gain=option.score*.06;
   const reach=.4+.6*covers[index];
   for(let i=0;i<best.length;i++)gain+=Math.max(0,scores[index][i]*reach-best[i])*weights[i]/total;
   if(gain>most){most=gain;found=index;}
  });
  if(found<0)break;
  scores[found].forEach((value,i)=>{best[i]=Math.max(best[i],value*(.4+.6*covers[found]));});
  add(options[found]);
 }
 // Every cell needs something to copy, including the middle of a wide hole.
 for(let extra=0;extra<8;extra++){
  const missing=pick(cells.filter((_,i)=>!taken[i]),60);
  if(!missing.length)return chosen;
  let found:Shift|undefined,most=0;
  for(const option of rough){
   let count=0;
   for(const p of missing)if(reaches(p,option))count++;
   const value=count*(.2+option.score);
   if(value>most){most=value;found=option;}
  }
  if(!found)break;
  add(found);
 }
 return taken.includes(0)?[]:chosen;
}

/**
 * Cost of using each displacement in each part of the hole, by how different it looks from the
 * surroundings nearest to that part, even if nothing lines up. Without it, a smooth sky would hide its own seams in the middle of a cliff.
 */
function misfits(field:Field,{samples,inside}:Comparison,shifts:Shift[]){
 const {cols,rows,hole}=field,look=appearanceOf(field);
 const block=4,wide=Math.ceil(cols/block),reach=Math.sqrt(cellsOf(hole).length)*.3+1;
 const used=new Uint8Array(wide*Math.ceil(rows/block));
 for(const p of cellsOf(hole))used[((p/cols|0)/block|0)*wide+(p%cols/block|0)]=1;
 const parts=cellsOf(used).map(b=>{
  const x=(b%wide+.5)*block,y=((b/wide|0)+.5)*block;
  const distances=samples.map(p=>Math.hypot(p%cols-x,(p/cols|0)-y)),nearest=Math.min(...distances);
  return {b,near:distances.map(value=>Math.exp((nearest-value)/reach))};
 });
 return shifts.map(({x,y})=>{
  const found=samples.map(p=>{
   const sx=p%cols+x,sy=(p/cols|0)+y;
   if(!inside(sx,sy))return;
   let sum=0;
   for(let c=0;c<4;c++){const d=look[p*4+c]-look[(sy*cols+sx)*4+c];sum+=d*d;}
   return Math.exp(-sum/2200);
  }),output=new Float32Array(used.length);
  for(const {b,near} of parts){
   let sum=0,total=.5;
   near.forEach((weight,i)=>{const value=found[i];if(value!==undefined){sum+=weight*value;total+=weight;}});
   output[b]=(1-sum/total)*misfitCost;
  }
  return (p:number)=>output[((p/cols|0)/block|0)*wide+(p%cols/block|0)];
 });
}

const forbidden=1e5,misfitCost=50,maxGap=130;
const sides=[[1,0],[-1,0],[0,1],[0,-1]] as const;
/** Costs shared by the coarse and the fine pass. A seam is cheap where both copies look the same. */
export function seamCosts(field:Field,features:Float32Array,valid:Uint8Array,shifts:Shift[]){
 const {cols,rows,hole}=field,longest=Math.max(cols,rows);
 const at=(p:number,label:number)=>{
  const x=p%cols+shifts[label].x,y=(p/cols|0)+shifts[label].y;
  return x>=0&&y>=0&&x<cols&&y<rows?y*cols+x:-1;
 };
 return {
  /** Copying `label` into `p`, compared with the photo where they touch. */
  place:(p:number,label:number)=>{
   const from=at(p,label);
   if(from<0||!valid[from])return forbidden;
   // Photos change more from top to bottom than sideways, so copies from the same height are preferred.
   let sum=(Math.abs(shifts[label].x)*1.5+Math.abs(shifts[label].y)*30)/longest;
   const x=p%cols,y=p/cols|0;
   for(const [sx,sy] of sides){
    const nx=x+sx,ny=y+sy,n=ny*cols+nx;
    if(nx<0||ny<0||nx>=cols||ny>=rows||hole[n])continue;
    const beside=at(n,label);
    sum+=(beside<0?maxGap:Math.min(maxGap,gap(features,n,beside)))*3*(1+Math.min(5,slopeAt(features,n)/60));
   }
   return sum;
  },
  seam:(p:number,q:number,a:number,b:number)=>{
   if(a===b)return 0;
   const pa=at(p,a),pb=at(p,b),qa=at(q,a),qb=at(q,b);
   return 4+(pa<0||pb<0?maxGap:Math.min(maxGap,gap(features,pa,pb)))+(qa<0||qb<0?maxGap:Math.min(maxGap,gap(features,qa,qb)));
  },
 };
}

export const pause=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});
/** Chooses one displacement per hole cell so the seams between copies are hidden (alpha expansion). */
export async function assignShifts(field:Field,cancelled:()=>boolean):Promise<ShiftMap|undefined>{
 const {cols,hole}=field,features=featuresOf(field),valid=copyable(field);
 const comparison=compare(field,features,valid),shifts=findShifts(field,comparison);
 if(!shifts.length)return;
 const {place,seam}=seamCosts(field,features,valid,shifts);
 const cells=cellsOf(hole),index=new Int32Array(hole.length).fill(-1);
 cells.forEach((p,i)=>{index[p]=i;});
 const misfit=misfits(field,comparison,shifts);
 const unary=shifts.map((_,label)=>Float32Array.from(cells,p=>place(p,label)+misfit[label](p)));
 const labels=new Int16Array(hole.length).fill(-1);
 cells.forEach((p,i)=>{
  let best=0;
  for(let label=1;label<shifts.length;label++)if(unary[label][i]<unary[best][i])best=label;
  labels[p]=best;
 });
 const cut=createCut(cells.length,cells.length*2);
 for(let round=0;round<3;round++){
  let changed=0;
  // Later rounds only settle the borders between the displacements that are still in use.
  const used=new Set(labels);
  for(let label=0;label<shifts.length;label++){
   if(round&&!used.has(label))continue;
   await pause();
   if(cancelled())return;
   cut.clear();
   const keep=Float32Array.from(cells,(p,i)=>unary[labels[p]][i]),change=Float32Array.from(unary[label]);
   cells.forEach((p,i)=>{
    for(const step of [1,cols]){
     const q=p+step;
     if(step===1&&(p+1)%cols===0||q>=hole.length||!hole[q])continue;
     const j=index[q],both=seam(p,q,labels[p],labels[q]),pKeeps=seam(p,q,labels[p],label),qKeeps=seam(p,q,label,labels[q]);
     // Pair costs written as one-sided costs plus a single link between the two cells.
     keep[i]+=pKeeps;keep[j]+=both-pKeeps;
     cut.link(j,i,Math.max(0,pKeeps+qKeeps-both),0);
    }
   });
   for(let i=0;i<cells.length;i++)cut.node(i,keep[i],change[i]);
   cut.solve();
   cells.forEach((p,i)=>{if(!cut.isSource(i)&&labels[p]!==label&&unary[label][i]<forbidden){labels[p]=label;changed++;}});
  }
  if(changed<cells.length*.01)break;
 }
 return {shifts,labels};
}
