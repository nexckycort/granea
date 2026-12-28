import type {Shift} from './seams';
import type {Turns} from './turns';

/** RGBA copy of the same area with `scale` pixels per cell, used to line up copies between cells. */
export type Detail={pixels:Uint8Array;cols:number;rows:number;scale:number};

/** Difference from which two places are simply not the same thing. */
const mismatch=45;

/** Light of the pixels, worked out the first time each one is read. Nearby displacements read the same ones. */
function createLight(pixels:Uint8Array){
 const known=new Float64Array(pixels.length/4);
 return {
  known,
  read:(i:number)=>known[i]||(known[i]=pixels[i*4]*.3+pixels[i*4+1]*.59+pixels[i*4+2]*.11),
 };
}
type Light=ReturnType<typeof createLight>;

/** Places of the values with these ranks, from the largest to the smallest. Equal values keep their order. */
function ranked(values:Float64Array,ranks:number[]){
 const sorted=Float64Array.from(values).sort(),last=values.length-1;
 // Ranks wanted among the places that share each value.
 const wanted=new Map<number,{next:number;ranks:number[]}>();
 let first=0;
 ranks.forEach(rank=>{
  const value=sorted[last-rank];
  while(sorted[last-first]>value)first++;
  const group=wanted.get(value);
  if(group)group.ranks.push(rank);else wanted.set(value,{next:first,ranks:[rank]});
 });
 const places=new Map<number,number>();
 for(let i=0;i<values.length;i++){
  const group=wanted.get(values[i]);
  if(group&&group.ranks.includes(group.next++))places.set(group.next-1,i);
 }
 return ranks.map(rank=>places.get(rank)!);
}

/** Pixels around the hole, two to four cells away from it. */
function ringOf(cols:number,outside:Float32Array,{cols:width,rows:height,scale}:Detail){
 const ring:number[]=[];
 for(let p=0;p<outside.length;p++)if(outside[p]>=2&&outside[p]<=4)for(let n=0;n<scale*scale;n++){
  const x=p%cols*scale+n%scale,y=(p/cols|0)*scale+(n/scale|0);
  if(x>=2&&y>=2&&x<width-2&&y<height-2)ring.push(y*width+x);
 }
 return ring;
}
function slopesOf(ring:number[],{read}:Light,width:number){
 const slopes=new Float64Array(ring.length);
 for(let k=0;k<ring.length;k++){
  const i=ring[k];
  slopes[k]=Math.abs(read(i+1)-read(i-1))+Math.abs(read(i+width)-read(i-width));
 }
 return slopes;
}
/**
 * Places of the ring to compare. Edges decide the alignment. Flat areas match anywhere, so they only take
 * part when nothing else does.
 */
function pointsOf(ring:number[],slopes:Float64Array){
 const kept=Math.ceil(ring.length*.3),step=Math.max(1,kept/260);
 const ranks=Array.from({length:Math.floor(kept/step)},(_,i)=>Math.floor(i*step));
 return Int32Array.from(ranked(slopes,ranks),k=>ring[k]);
}

type Points={places:Int32Array;light:Float64Array;across:Float64Array;down:Float64Array};
type Best={least:number;x:number;y:number};
/**
 * Tries the moves of one row, from `baseX-reach` to `baseX+reach`, and keeps the best one. All of them
 * advance together from place to place, because neighbouring moves read almost the same pixels.
 * Everything here is a parameter or a local: Hermes reaches those much faster than what surrounds a
 * function, or than any variable of an asynchronous one.
 */
function tryRow({places,light,across,down}:Points,{known,read}:Light,sums:Float64Array,width:number,height:number,baseX:number,moveY:number,offset:number,best:Best){
 const count=places.length,moves=sums.length,reach=(moves-1)/2,least=best.least;
 for(let k=0;k<moves;k++)sums[k]=(Math.abs(k-reach)+offset)/reach*count*.15;
 for(let i=0;i<count;i++){
  const place=places[i],x=place%width+baseX-reach,y=(place/width|0)+moveY;
  if(y<1||y>=height-1){for(let k=0;k<moves;k++)sums[k]+=mismatch;continue;}
  // Moves that stay inside the photo.
  const from=x<1?Math.min(moves,1-x):0,to=Math.max(from,Math.min(moves,width-1-x));
  for(let k=0;k<from;k++)sums[k]+=mismatch;
  for(let k=to;k<moves;k++)sums[k]+=mismatch;
  if(from<to){
   const start=y*width+x,h=across[i],v=down[i],own=light[i];
   let left=known[start+from-1]||read(start+from-1),middle=known[start+from]||read(start+from);
   for(let k=from,at=start+from;k<to;k++,at++){
    const right=known[at+1]||read(at+1);
    // Most places are already too different sideways, which saves reading the rest.
    let difference=right-left-h;
    if(difference<0)difference=-difference;
    if(difference<mismatch){
     const slope=(known[at+width]||read(at+width))-(known[at-width]||read(at-width))-v;
     difference+=slope<0?-slope:slope;
     if(difference<mismatch)difference+=Math.abs(middle-own)*.3;
    }
    sums[k]+=difference<mismatch?difference:mismatch;
    left=middle;middle=right;
   }
  }
  // Sums only grow, so the row is lost once all of them are over the best one.
  if((i&15)===15){
   let k=0;
   while(k<moves&&sums[k]>=least)k++;
   if(k===moves)return;
  }
 }
 for(let k=0;k<moves;k++)if(sums[k]<best.least){best.least=sums[k];best.x=baseX+k-reach;best.y=moveY;}
}

/**
 * Moves each copy by less than a coarse cell so lines meet exactly on both sides of the hole. Undefined
 * when it was cancelled. `outside` is the distance of each cell to the hole.
 */
export async function alignShifts(cols:number,outside:Float32Array,shifts:Shift[],used:Set<number>,detail:Detail,factor:number,cancelled:()=>boolean,turns:Turns){
 const {cols:width,rows:height,scale}=detail,light=createLight(detail.pixels),{read}=light;
 const ring=ringOf(cols,outside,detail),slopes=slopesOf(ring,light,width);
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const places=pointsOf(ring,slopes);
 if(turns.due()){await turns.rest();if(cancelled())return;}
 const points={places,light:Float64Array.from(places,i=>read(i)),across:Float64Array.from(places,i=>read(i+1)-read(i-1)),down:Float64Array.from(places,i=>read(i+width)-read(i-width))};
 const reach=factor*scale,sums=new Float64Array(reach*2+1),output=[...shifts];
 for(let label=0;label<shifts.length;label++){
  if(!used.has(label))continue;
  const {x,y}=shifts[label],best:Best={least:Infinity,x:x*scale,y:y*scale};
  for(let oy=-reach;oy<=reach;oy++){
   tryRow(points,light,sums,width,height,x*scale,y*scale+oy,Math.abs(oy),best);
   if(turns.due()){await turns.rest();if(cancelled())return;}
  }
  output[label]={x:best.x/scale,y:best.y/scale};
 }
 return output;
}
