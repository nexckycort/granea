import {cellsOf,distanceInside,holeBounds,type Field} from './field';

const sample=(cells:number[],count:number)=>{
 const step=Math.max(1,cells.length/count);
 return Array.from({length:Math.min(count,cells.length)},(_,i)=>cells[Math.floor(i*step)]!);
};

/** Fine contrast around each cell, used to pair skin with skin instead of with out-of-focus areas. */
function detailMap({cols,rows,rgb}:Field){
 const detail=new Float32Array(cols*rows);
 for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
  const i=(y*cols+x)*3+1;
  detail[i/3|0]=Math.abs(4*rgb[i]!-rgb[i-3]!-rgb[i+3]!-rgb[i-cols*3]!-rgb[i+cols*3]!);
 }
 return detail;
}

/**
 * Finds the clean area whose surroundings best match those of the blemish. One offset serves the whole
 * brush mark, so the copied texture stays continuous. The mean difference costs little because the
 * tone correction removes it.
 */
export function healOffset(field:Field):[number,number]|undefined{
 const {cols,rows,rgb,hole}=field;
 const bounds=holeBounds(field);
 if(!bounds)return;
 const outside=distanceInside(Uint8Array.from(hole,value=>value?0:1),cols,rows);
 const ringCells=[...outside.keys()].filter(i=>outside[i]!>0&&outside[i]!<=3);
 const holeCells=cellsOf(hole);
 if(!ringCells.length)return;
 const ring=sample(ringCells,110),inside=sample(holeCells,70);
 // The first sweep covers every position with few samples. The best ones are judged with all of them.
 const quick={ring:sample(ringCells,36),inside:sample(holeCells,20)},full={ring,inside};
 const detail=detailMap(field);
 const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
 const ringDetail=mean(ring.map(i=>detail[i]!));
 const ringLight=ring.map(i=>rgb[i*3+1]!),ringMean=mean(ringLight);
 const ringSpread=mean(ringLight.map(v=>(v-ringMean)**2));
 const size=Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)+1;
 // Cells touching the hole are read when the edges are matched, so they must stay inside too.
 const minX=1-bounds.left,maxX=cols-2-bounds.right,minY=1-bounds.top,maxY=rows-2-bounds.bottom;

 function score(dx:number,dy:number,limit:number,{ring:edge,inside:middle}=full){
  const shift=dy*cols+dx;
  let r=0,g=0,b=0,squares=0,count=0;
  for(const i of edge){
   const x=i%cols+dx,y=(i/cols|0)+dy;
   if(x<0||y<0||x>=cols||y>=rows)continue;
   const j=i+shift;
   if(hole[j])return Infinity;
   const dr=rgb[i*3]!-rgb[j*3]!,dg=rgb[i*3+1]!-rgb[j*3+1]!,db=rgb[i*3+2]!-rgb[j*3+2]!;
   r+=dr;g+=dg;b+=db;squares+=dr*dr+dg*dg+db*db;count++;
  }
  if(count<edge.length*.6)return Infinity;
  const level=(r*r+g*g+b*b)/count/count;
  const base=squares/count-level+level*.12;
  if(base>limit)return Infinity;
  let light=0,lightSquares=0,texture=0;
  for(const i of middle){
   const j=i+shift;
   if(hole[j])return Infinity;
   const v=rgb[j*3+1]!;light+=v;lightSquares+=v*v;texture+=detail[j]!;
  }
  const n=middle.length,spread=lightSquares/n-(light/n)**2;
  const penalty=Math.max(0,spread-ringSpread)*1.5+Math.abs(texture/n-ringDetail)*2;
  return (base+penalty+1)*(1+.2*Math.hypot(dx,dy)/size);
 }
 const clean=(dx:number,dy:number)=>holeCells.every(i=>{
  const j=i+dy*cols+dx;
  return !hole[j]&&!hole[j-1]&&!hole[j+1]&&!hole[j-cols]&&!hole[j+cols];
 });

 const step=Math.max(1,Math.round(size/16));
 let best:{dx:number;dy:number;score:number}[]=[];
 for(let dy=minY;dy<=maxY;dy+=step)for(let dx=minX;dx<=maxX;dx+=step){
  const value=score(dx,dy,best.length<16?Infinity:best.at(-1)!.score,quick);
  if(value===Infinity)continue;
  best.push({dx,dy,score:value});
  best=best.sort((a,b)=>a.score-b.score).slice(0,16);
 }
 const refined=best.flatMap(({dx,dy})=>{
  const options:typeof best=[];
  for(let oy=1-step;oy<step;oy++)for(let ox=1-step;ox<step;ox++){
   const x=dx+ox,y=dy+oy;
   if(x>=minX&&x<=maxX&&y>=minY&&y<=maxY)options.push({dx:x,dy:y,score:score(x,y,Infinity)});
  }
  return options;
 }).filter(option=>option.score<Infinity).sort((a,b)=>a.score-b.score);
 const chosen=refined.find(({dx,dy})=>clean(dx,dy));
 return chosen&&[chosen.dx,chosen.dy];
}
