import {cellsOf,type Field} from './field';
import {channels,slopeAt,type Shift} from './seams';
import type {Turns} from './turns';

const sampleCount=240,shiftCount=32,tolerance=34;
/** Squared difference that is over the tolerance even after rounding. */
const limit=tolerance*tolerance+1;
const pick=(from:number[],count:number)=>Array.from({length:Math.min(count,from.length)},(_,i)=>from[Math.floor(i*from.length/Math.min(count,from.length))]);

/** Everything needed to tell how well a displacement repeats the surroundings of the hole. */
export function compare({cols,rows}:Field,values:Float32Array,outside:Float32Array,valid:Uint8Array){
 const ring=cellsOf(Uint8Array.from(outside,value=>value>0&&value<=3?1:0));
 const samples=pick(ring,sampleCount);
 // Lines crossing the hole take few cells of its border, but a broken one is what gives it away.
 const weights=Float32Array.from(samples,p=>1+Math.min(8,slopeAt(values,p)/16));
 // The photo in the middle of an empty area three times as large. Any displacement stays inside it, so
 // one lookup gives the cell to copy, or -1 when it is in the hole or beyond the photo.
 const wide=cols*3,source=new Int32Array(wide*rows*3).fill(-1);
 const home=(p:number)=>((p/cols|0)+rows)*wide+p%cols+cols;
 for(let p=0;p<valid.length;p++)if(valid[p])source[home(p)]=p;
 const looks=new Float32Array(samples.length*channels);
 samples.forEach((p,i)=>looks.set(values.subarray(p*channels,(p+1)*channels),i*channels));
 return {
  samples,weights,looks,values,source,home,homes:Int32Array.from(samples,home),
  step:({x,y}:Shift)=>y*wide+x,
  /** Likeness of a sample and a cell. Zero for different places. */
  likeness:(sample:number,cell:number)=>{
   const i=sample*channels,j=cell*channels;
   const r=looks[i]-values[j],g=looks[i+1]-values[j+1],b=looks[i+2]-values[j+2];
   let sum=r*r+g*g+b*b;
   if(sum>limit)return 0;
   const h=looks[i+3]-values[j+3],v=looks[i+4]-values[j+4];
   sum=sum+h*h+v*v;
   if(sum>limit)return 0;
   const d=Math.sqrt(sum)/tolerance;
   return d<1?1-d*d:0;
  },
 };
}
export type Comparison=ReturnType<typeof compare>;

type Rated=Shift&{score:number;sum:number};
/** Room for rounding when a bound is not added up in the same order as the value it stands for. */
const slack=1+1e-6;

/**
 * Adds up the likeness of one sample out of `every`. Undefined when the score cannot reach `floor`. It
 * runs hundreds of thousands of times, so it calls nothing and reads only locals, which Hermes reaches
 * much faster than what surrounds a function.
 */
function addUp({weights,looks,values,source,homes}:Comparison,rest:Float64Array,jump:number,every:number,least:number,factor:number,floor:number){
 const count=weights.length;
 let sum=0,seen=0;
 for(let i=0;i<count;i+=every){
  const cell=source[homes[i]+jump];
  if(cell>=0){
   const a=i*channels,b=cell*channels,weight=weights[i];
   const red=looks[a]-values[b],green=looks[a+1]-values[b+1],blue=looks[a+2]-values[b+2];
   let gap=red*red+green*green+blue*blue;
   seen+=weight;
   if(gap<=limit){
    const h=looks[a+3]-values[b+3],v=looks[a+4]-values[b+4];
    gap=gap+h*h+v*v;
    const d=gap>limit?1:Math.sqrt(gap)/tolerance;
    if(d<1)sum+=(1-d*d)*weight;
   }
  }
  if(floor&&(i&15)===15&&(sum+rest[i+1])/Math.max(seen+rest[i+1],least)*factor*slack<floor)return;
 }
 return {sum,seen};
}
function countReached(source:Int32Array,targets:Int32Array,jump:number){
 let covered=0;
 for(let i=0;i<targets.length;i++)if(source[targets[i]+jump]>=0)covered++;
 return covered;
}

function createRating({cols,rows}:Field,comparison:Comparison,probes:number[]){
 const {weights,source,home,step}=comparison,targets=Int32Array.from(probes,home);
 const total=weights.reduce((a,b)=>a+b,0);
 // Weight of each sample and all that follow, to know how much a rating can still improve.
 const rest=new Float64Array(weights.length+1);
 for(let i=weights.length-1;i>=0;i--)rest[i]=rest[i+1]+weights[i];
 return {
  total,
  cover:(shift:Shift)=>countReached(source,targets,step(shift))/probes.length,
  /** Rates with one sample out of `every`. Undefined when the result is not above `floor`. */
  rate:(x:number,y:number,every:number,floor=0):Rated|undefined=>{
   const jump=step({x,y}),covered=countReached(source,targets,jump);
   if(!covered)return;
   // A copy that fills much of the hole needs fewer seams. One seen from a single side can still fit.
   const cover=.3+.7*Math.sqrt(covered/probes.length),near=1-.15*Math.abs(x)/cols-.45*Math.abs(y)/rows;
   if(cover*near<=floor)return;
   const least=total/every*.3,added=addUp(comparison,rest,jump,every,least,cover*near,floor);
   if(!added)return;
   const score=added.sum/Math.max(added.seen,least)*cover*near;
   return score>floor?{x,y,score,sum:added.sum}:undefined;
  },
 };
}

/** What a displacement adds over the best that is already chosen for each sample. */
function gainOf(own:Float32Array,best:Float32Array,weights:Float32Array,reach:number,total:number,start:number){
 let gain=start;
 for(let i=0;i<own.length;i++){
  const extra=own[i]*reach-best[i];
  if(extra>0)gain+=extra*weights[i]/total;
 }
 return gain;
}
/** The option that can add the most. Between equals the first one wins, once all of them are up to date. */
function leading(most:number[],round:Int8Array,current:number){
 let found=-1,top=0;
 for(let i=0;i<most.length;i++){
  const value=most[i];
  if(value>top||found>=0&&value===top&&round[found]===current&&round[i]!==current){found=i;top=value;}
 }
 return found;
}

/**
 * Displacements that repeat what surrounds the hole. Copying along the same few displacements keeps
 * horizons, walls and repeated patterns aligned across it. Each new one is chosen for the part of the
 * surroundings that the previous ones explain worst. Empty when some cell has nothing to copy, and
 * undefined when it was cancelled.
 */
export async function findShifts(field:Field,comparison:Comparison,cancelled:()=>boolean,turns:Turns):Promise<Shift[]|undefined>{
 const {cols,rows,hole}=field,{samples,weights,source,home,homes,step,likeness}=comparison;
 const cells=cellsOf(hole),probes=pick(cells,40);
 if(!samples.length||!cells.length)return [];
 const {total,cover,rate}=createRating(field,comparison,probes);
 const columns=probes.map(p=>p%cols),left=Math.min(...columns),right=Math.max(...columns);
 const top=probes[0]/cols|0,bottom=probes[probes.length-1]/cols|0;
 const rough:Rated[]=[];
 for(let y=1-rows;y<rows;y+=2){
  // Beyond these rows and columns the whole hole would copy from outside the photo.
  if(bottom+y<0||top+y>=rows)continue;
  for(let x=1-cols;x<cols;x+=2){
   if(right+x<0||left+x>=cols)continue;
   const rated=Math.abs(x)+Math.abs(y)<3?undefined:rate(x,y,3);
   if(rated)rough.push(rated);
  }
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 rough.sort((a,b)=>b.score-a.score);
 // One per small block of displacements, so near ones do not crowd out those that cross the hole.
 const blocks=new Set<number>(),options:Rated[]=[];
 for(const {x,y} of rough){
  if(options.length===320)break;
  const block=Math.floor((y+rows)/2)*4096+Math.floor((x+cols)/5);
  if(blocks.has(block))continue;
  blocks.add(block);
  let best=rate(x,y,1)??{x,y,score:0,sum:0};
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++)if(ox||oy)best=rate(x+ox,y+oy,1,best.score)??best;
  options.push(best);
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 const taken=new Uint8Array(cells.length),chosen:Shift[]=[];
 const add=({x,y}:Shift)=>{
  chosen.push({x,y});
  const jump=step({x,y});
  cells.forEach((p,i)=>{if(source[home(p)+jump]>=0)taken[i]=1;});
 };
 const best=new Float32Array(samples.length),reaches=options.map(option=>.4+.6*cover(option));
 const scores:(Float32Array|undefined)[]=[];
 const scoresOf=(index:number)=>{
  const jump=step(options[index]);
  return scores[index]??=Float32Array.from(homes,(at,i)=>source[at+jump]<0?0:likeness(i,source[at+jump]));
 };
 // What an option adds only falls as others are chosen, so its last known gain is the most it can add
 // now. Only those that could still win are worked out again.
 const most=options.map(({score,sum},i)=>(score*.06+sum*reaches[i]/total)*slack),round=new Int8Array(options.length).fill(-1);
 while(chosen.length<shiftCount){
  let found=-1;
  for(;;){
   found=leading(most,round,chosen.length);
   if(found<0||round[found]===chosen.length)break;
   most[found]=gainOf(scoresOf(found),best,weights,reaches[found],total,options[found].score*.06);
   round[found]=chosen.length;
   if(turns.due()){await turns.rest();if(cancelled())return;}
  }
  if(found<0)break;
  const option=options[found],reach=reaches[found];
  scoresOf(found).forEach((value,i)=>{best[i]=Math.max(best[i],value*reach);});
  add(option);
  options.forEach(({x,y},i)=>{if(Math.abs(x-option.x)+Math.abs(y-option.y)<2)most[i]=0;});
 }
 // Every cell needs something to copy, including the middle of a wide hole.
 for(let extra=0;extra<8;extra++){
  const missing=pick(cells.filter((_,i)=>!taken[i]),60);
  if(!missing.length)return chosen;
  let found:Shift|undefined,highest=0;
  const places=missing.map(home);
  for(const option of rough){
   // The best ones come first, so none of the rest can fill enough to win.
   if(missing.length*(.2+option.score)<=highest)break;
   const jump=step(option);
   let count=0;
   for(const at of places)if(source[at+jump]>=0)count++;
   const value=count*(.2+option.score);
   if(value>highest){highest=value;found=option;}
  }
  if(!found)break;
  add(found);
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 return taken.includes(0)?[]:chosen;
}
