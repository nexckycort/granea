import {holeBounds,type Field} from './field';
import type {Box} from './model';
import {createTurns} from './turns';

/** Copy instructions for the cells around a hole, ready to upload as two small textures. */
export type Patch={left:number;top:number;cols:number;rows:number;offsets:Uint8Array;tone:Uint8Array;range:number};

const offsetBase=512;
const sideX=[1,-1,0,0],sideY=[0,0,1,-1];
/** Offsets are measured in cells, with a precision of a quarter. */
export function encodeOffset(output:Uint8Array,cell:number,dx:number,dy:number){
 const x=Math.round((dx+offsetBase)*4),y=Math.round((dy+offsetBase)*4);
 output[cell*4]=x>>4;output[cell*4+1]=y>>4;
 output[cell*4+2]=(x>>2&3)|(y>>2&3)<<2|(x&3)<<4|(y&3)<<6;output[cell*4+3]=255;
}

export function decodeOffset(data:Uint8Array,cell:number):[number,number]{
 const low=data[cell*4+2]!;
 return [data[cell*4]!*4+(low&3)+(low>>4&3)/4-offsetBase,data[cell*4+1]!*4+(low>>2&3)+(low>>6)/4-offsetBase];
}

/** Packs signed RGB differences around mid-grey, using the whole byte range for the largest one. */
export function encodeTone(values:Float32Array){
 let range=1;
 for(const value of values)range=Math.max(range,Math.abs(value));
 const output=new Uint8Array(values.length/3*4);
 for(let i=0;i<values.length/3;i++){
  for(let c=0;c<3;c++)output[i*4+c]=Math.round((values[i*3+c]!/range*.5+.5)*254);
  output[i*4+3]=255;
 }
 return {tone:output,range:range/255};
}

/**
 * Brings every cell closer to what its equation asks for, and returns the largest change. `links` holds
 * where the four neighbours of each cell are in `solved`.
 */
function relax(solved:Float32Array,links:Int32Array,degree:Uint8Array,constant:Float32Array,pull:number,relaxation:number){
 let change=0;
 for(let index=0;index<degree.length;index++){
  if(!degree[index])continue;
  const k=index*4,a=links[k]!,b=links[k+1]!,d=links[k+2]!,e=links[k+3]!,divisor=degree[index]!+pull;
  for(let c=0,at=index*3;c<3;c++,at++){
   const old=solved[at]!;
   const delta=((constant[at]!+solved[a+c]!+solved[b+c]!+solved[d+c]!+solved[e+c]!)/divisor-old)*relaxation;
   solved[at]=old+delta;
   if(delta>change)change=delta;else if(-delta>change)change=-delta;
  }
 }
 return change;
}

/**
 * Solves the smooth color correction that makes copied cells meet the photo at the edge of the hole and
 * each other at seams (Poisson blending). The correction has no detail of its own, so it can be
 * computed on the small grid and added to the full-resolution texture. `pull` draws it towards zero
 * away from the edges, which stops the color of a touching object from tinting a whole fill. Undefined
 * without a hole, or when it was cancelled.
 */
export async function blendPatch(field:Field,dx:Float32Array,dy:Float32Array,limit:number,pull:number,cancelled:()=>boolean):Promise<Patch|undefined>{
 const {cols,rows,rgb,hole}=field;
 const turns=createTurns(),bounds=holeBounds(field);
 if(!bounds)return;
 const left=Math.max(0,bounds.left-2),top=Math.max(0,bounds.top-2);
 const width=Math.min(cols-1,bounds.right+2)-left+1,height=Math.min(rows-1,bounds.bottom+2)-top+1;
 const near=(x:number,y:number)=>Math.max(0,Math.min(rows-1,y))*cols+Math.max(0,Math.min(cols-1,x));
 /** Color of a place between cells, as the shader will copy it. */
 function read(x:number,y:number,c:number){
  const left=Math.floor(x),top=Math.floor(y),fx=x-left,fy=y-top;
  if(!fx&&!fy)return rgb[near(x,y)*3+c]!;
  const row=(at:number)=>rgb[near(left,at)*3+c]!*(1-fx)+rgb[near(left+1,at)*3+c]!*fx;
  return row(top)*(1-fy)+row(top+1)*fy;
 }
 // A larger jump at the edge is a line that does not meet, not a different tone to spread inwards.
 const step=limit*.75;
 const tone=new Float32Array(cols*rows*3);
 const cells:number[]=[];
 for(let y=bounds.top;y<=bounds.bottom;y++)for(let x=bounds.left;x<=bounds.right;x++)if(hole[y*cols+x])cells.push(y*cols+x);

 // Per cell: up to four neighbours, and the constant part of its equation.
 const place=new Int32Array(cols*rows);
 cells.forEach((p,index)=>{place[p]=index;});
 // Missing neighbours point to an extra cell that always stays at zero.
 const solved=new Float32Array((cells.length+1)*3),links=new Int32Array(cells.length*4).fill(cells.length*3),degree=new Uint8Array(cells.length),constant=new Float32Array(cells.length*3);
 cells.forEach((p,index)=>{
  const x=p%cols,y=p/cols|0;
  for(let side=0;side<4;side++){
   const nx=x+sideX[side]!,ny=y+sideY[side]!;
   if(nx<0||ny<0||nx>=cols||ny>=rows)continue;
   const q=ny*cols+nx;
   degree[index]!++;
   if(!hole[q]){
    for(let c=0;c<3;c++)constant[index*3+c]!+=Math.max(-step,Math.min(step,rgb[q*3+c]!-read(nx+dx[p]!,ny+dy[p]!,c)));
    continue;
   }
   links[index*4+side]=place[q]!*3;
   if(dx[p]===dx[q]&&dy[p]===dy[q])continue;
   for(let c=0;c<3;c++){
    const own=read(x+dx[p]!,y+dy[p]!,c),beside=read(nx+dx[p]!,ny+dy[p]!,c);
    const across=read(x+dx[q]!,y+dy[q]!,c),theirs=read(nx+dx[q]!,ny+dy[q]!,c);
    constant[index*3+c]!+=.5*(own-beside+across-theirs)-own+theirs;
   }
  }
 });
 const side=Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)+1;
 const spread=Math.cos(Math.PI/(side+1))*4/(4+pull);
 const relaxation=2/(1+Math.sqrt(1-spread*spread));
 for(let pass=0;pass<Math.min(260,40+side*2);pass++){
  const change=relax(solved,links,degree,constant,pull,relaxation);
  if(change<.25)break;
  if(turns.due()){await turns.rest();if(cancelled())return;}
 }
 cells.forEach((p,index)=>{for(let c=0;c<3;c++)tone[p*3+c]=solved[index*3+c]!;});

 // The shader blends neighbouring cells, so cells just outside continue the nearest copy.
 const offsets=new Uint8Array(width*height*4),values=new Float32Array(width*height*3);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const gx=left+x,gy=top+y,p=gy*cols+gx,cell=y*width+x;
  let from=hole[p]?p:-1;
  for(let reach=1;from<0&&reach<=2;reach++)for(let oy=-reach;oy<=reach&&from<0;oy++)for(let ox=-reach;ox<=reach&&from<0;ox++){
   const nx=gx+ox,ny=gy+oy;
   if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&hole[ny*cols+nx])from=ny*cols+nx;
  }
  if(from<0){encodeOffset(offsets,cell,0,0);continue;}
  encodeOffset(offsets,cell,dx[from]!,dy[from]!);
  for(let c=0;c<3;c++){
   const value=hole[p]?tone[p*3+c]!:rgb[p*3+c]!-read(gx+dx[from]!,gy+dy[from]!,c);
   values[cell*3+c]=Math.max(-limit,Math.min(limit,value));
  }
 }
 return {left,top,cols:width,rows:height,offsets,...encodeTone(values)};
}

export const patchBox=(patch:Patch,window:Box,cols:number,rows:number):Box=>({
 x:window.x+patch.left/cols*window.width,y:window.y+patch.top/rows*window.height,
 width:patch.cols/cols*window.width,height:patch.rows/rows*window.height,
});
