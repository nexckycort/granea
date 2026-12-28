import type {Field} from './field';

/** Displacement from a hole cell to the cell it copies. */
export type Shift={x:number;y:number};

export const channels=5;
const colorWeight=.6,slopeWeight=4;
/**
 * Color plus the slope of the light. Slopes weigh more because the blend that follows can correct a
 * different tone, but not a broken line or a missing texture. Each cell is filled in by `read`.
 */
export function createFeatures({cols,rows,rgb,hole}:Field){
 const count=cols*rows,values=new Float32Array(count*channels),known=new Uint8Array(count);
 const soft=new Float32Array(count),softened=new Uint8Array(count);
 // Slopes come from a slightly blurred copy, where a horizon stands out from waves or leaves.
 function softAt(i:number){
  if(softened[i])return soft[i];
  softened[i]=1;
  const x=i%cols,y=i/cols|0,right=x+1<cols?x+1:x,bottom=y+1<rows?y+1:y;
  let sum=0,used=0;
  for(let ny=y>0?y-1:0;ny<=bottom;ny++)for(let nx=x>0?x-1:0;nx<=right;nx++){
   const n=ny*cols+nx;
   if(!hole[n]){sum+=rgb[n*3]*.3+rgb[n*3+1]*.59+rgb[n*3+2]*.11;used++;}
  }
  return soft[i]=sum/used;
 }
 function read(i:number){
  if(known[i])return;
  known[i]=1;
  const at=i*channels;
  values[at]=rgb[i*3]*colorWeight;values[at+1]=rgb[i*3+1]*colorWeight;values[at+2]=rgb[i*3+2]*colorWeight;
  if(hole[i])return;
  const x=i%cols;
  const left=x>0&&!hole[i-1]?i-1:i,right=x+1<cols&&!hole[i+1]?i+1:i;
  const up=i>=cols&&!hole[i-cols]?i-cols:i,down=i+cols<count&&!hole[i+cols]?i+cols:i;
  softAt(left);softAt(right);softAt(up);softAt(down);
  values[at+3]=(soft[right]-soft[left])*slopeWeight;
  values[at+4]=(soft[down]-soft[up])*slopeWeight;
 }
 return {values,read};
}
export type Features=ReturnType<typeof createFeatures>;
export const slopeAt=(values:Float32Array,p:number)=>Math.abs(values[p*channels+3])+Math.abs(values[p*channels+4]);
/** Difference between the features that start at two places of the table. */
export function gap(values:Float32Array,i:number,j:number){
 const r=values[i]-values[j],g=values[i+1]-values[j+1],b=values[i+2]-values[j+2],h=values[i+3]-values[j+3],v=values[i+4]-values[j+4];
 return Math.sqrt(r*r+g*g+b*b+h*h+v*v);
}

/** Cells that can be copied: known, and not touching the hole. */
export function copyable(outside:Float32Array){
 const output=new Uint8Array(outside.length);
 for(let p=0;p<output.length;p++)output[p]=outside[p]>1?1:0;
 return output;
}

export const forbidden=1e5,maxGap=130;
/** Fixed part of a seam between two different displacements. */
export const seamCost=4;
const sideX=[1,-1,0,0],sideY=[0,0,1,-1];
/** Costs shared by the coarse and the fine pass. A seam is cheap where both copies look the same. */
export function seamCosts({cols,rows,hole}:Field,{values,read}:Features,valid:Uint8Array,shifts:Shift[]){
 const longest=Math.max(cols,rows);
 const at=(p:number,label:number)=>{
  const x=p%cols+shifts[label].x,y=(p/cols|0)+shifts[label].y;
  return x>=0&&y>=0&&x<cols&&y<rows?y*cols+x:-1;
 };
 const between=(a:number,b:number)=>{
  if(a<0||b<0)return maxGap;
  read(a);read(b);
  return Math.min(maxGap,gap(values,a*channels,b*channels));
 };
 return {
  /** Copying `label` into `p`, compared with the photo where they touch. */
  place:(p:number,label:number)=>{
   const from=at(p,label);
   if(from<0||!valid[from])return forbidden;
   // Photos change more from top to bottom than sideways, so copies from the same height are preferred.
   let sum=(Math.abs(shifts[label].x)*1.5+Math.abs(shifts[label].y)*30)/longest;
   const x=p%cols,y=p/cols|0;
   for(let side=0;side<4;side++){
    const nx=x+sideX[side],ny=y+sideY[side],n=ny*cols+nx;
    if(nx<0||ny<0||nx>=cols||ny>=rows||hole[n])continue;
    const difference=between(n,at(n,label));
    read(n);
    sum+=difference*3*(1+Math.min(5,slopeAt(values,n)/60));
   }
   return sum;
  },
  seam:(p:number,q:number,a:number,b:number)=>a===b?0:seamCost+between(at(p,a),at(p,b))+between(at(q,a),at(q,b)),
 };
}
