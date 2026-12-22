import {cellsOf,distanceInside,type Field} from './field';
import {decodeOffset,encodeOffset} from './membrane';

/**
 * Object removal by patches, coarse to fine (Wexler-style completion with a PatchMatch search). This
 * file prepares each level and turns the matches into offsets. The search itself runs on the GPU in
 * complete.ts, because it reads millions of pixels.
 */
export type Offsets={dx:Int16Array;dy:Int16Array};

function half({cols,rows,rgb,hole}:Field):Field{
 const w=cols>>1,h=rows>>1;
 const output:Field={cols:w,rows:h,rgb:new Float32Array(w*h*3),hole:new Uint8Array(w*h)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const cells=[0,1,cols,cols+1].map(step=>y*2*cols+x*2+step);
  const known=cells.filter(i=>!hole[i]);
  output.hole[y*w+x]=known.length<4?1:0;
  const from=known.length?known:cells;
  for(let c=0;c<3;c++)output.rgb[(y*w+x)*3+c]=from.reduce((sum,i)=>sum+rgb[i*3+c]!,0)/from.length;
 }
 return output;
}

/** Cells that can be the centre of a copied patch: the whole patch is inside and known. */
function validSources({cols,rows,hole}:Field,radius:number){
 const valid=new Uint8Array(cols*rows);
 const distance=distanceInside(Uint8Array.from(hole,value=>value?0:1),cols,rows);
 for(let y=radius;y<rows-radius;y++)for(let x=radius;x<cols-radius;x++)valid[y*cols+x]=distance[y*cols+x]!>radius?1:0;
 return valid;
}

export function makeLevels(field:Field){
 const levels:Field[]=[{...field,rgb:Float32Array.from(field.rgb)}];
 for(;;){
  const last=levels.at(-1)!;
  // Thickness sets the depth of the pyramid: shrinking a thin strap further would only lose its edges.
  const thickness=distanceInside(last.hole,last.cols,last.rows).reduce((most,value)=>Math.max(most,value),0);
  if(thickness<=6||levels.length===5||Math.min(last.cols,last.rows)<28)return levels;
  const smaller=half(last);
  if(!validSources(smaller,2).includes(1))return levels;
  levels.push(smaller);
 }
}

/** Largest patch that still finds something to copy at this level. */
export function chooseSources(field:Field,preferred:number){
 for(let radius=preferred;radius>=1;radius--){
  const valid=validSources(field,radius);
  if(valid.includes(1))return {radius,valid};
 }
}

/**
 * Red: usable patch centre. Green: how far the color is trusted. Blue: cell to fill. Cells deeper than
 * `reached` are still empty, so they are neither filled nor compared.
 */
export function guideTexture(field:Field,valid:Uint8Array,depth:Float32Array,reached=Infinity){
 const output=new Uint8Array(valid.length*4);
 for(let i=0;i<valid.length;i++){
  const filled=depth[i]!<=reached;
  output[i*4]=valid[i]!*255;
  // Colors near the edge are known better than those in the middle, which are still guesses.
  output[i*4+1]=!filled?0:depth[i]?Math.max(4,Math.round(255*1.3**-depth[i]!)):255;
  output[i*4+2]=filled&&field.hole[i]?255:0;output[i*4+3]=255;
 }
 return output;
}
export function colorTexture({rgb}:Field){
 const output=new Uint8Array(rgb.length/3*4);
 for(let i=0;i<rgb.length/3;i++){
  output[i*4]=rgb[i*3]!;output[i*4+1]=rgb[i*3+1]!;output[i*4+2]=rgb[i*3+2]!;output[i*4+3]=255;
 }
 return output;
}

/** Deterministic noise, so the same brush mark starts from the same guess. */
function noise(){
 let state=0x2f6e2b1;
 return ()=>{
  state=state+0x6d2b79f5|0;
  let t=Math.imul(state^state>>>15,1|state);
  t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296;
 };
}
export type Matches={cols:number;rows:number;hole:Uint8Array;data:Uint8Array};
/** First guess of a level: the matches of the coarser one, or random places. */
export function startMatches(field:Field,valid:Uint8Array,coarse?:Matches){
 const {cols,rows,rgb,hole}=field;
 const cells=cellsOf(hole),sources=cellsOf(valid),random=noise();
 const data=new Uint8Array(cols*rows*4);
 for(let i=3;i<data.length;i+=4)data[i]=255;
 for(const p of cells){
  const x=p%cols,y=p/cols|0;
  let source=-1;
  if(coarse){
   const parent=Math.min(coarse.rows-1,y>>1)*coarse.cols+Math.min(coarse.cols-1,x>>1);
   const [sx,sy]=decodeOffset(coarse.data,parent);
   const nx=sx*2+(x&1),ny=sy*2+(y&1);
   if(coarse.hole[parent]&&nx<cols&&ny<rows&&valid[ny*cols+nx])source=ny*cols+nx;
  }
  if(source<0)source=sources[Math.floor(random()*sources.length)]!;
  encodeOffset(data,p,source%cols,source/cols|0);
  if(coarse)for(let c=0;c<3;c++)rgb[p*3+c]=rgb[source*3+c]!;
 }
 return data;
}

/**
 * Turns absolute matches into offsets, trading isolated ones for their neighbours' where that hides
 * the seam between two copied areas.
 */
export function settleOffsets(field:Field,valid:Uint8Array,matches:Uint8Array):Offsets{
 const {cols,rows,rgb,hole}=field;
 const cells=cellsOf(hole);
 const dx=new Int16Array(cols*rows),dy=new Int16Array(cols*rows);
 for(const p of cells){
  const [x,y]=decodeOffset(matches,p);
  dx[p]=x-p%cols;dy[p]=y-(p/cols|0);
 }
 const gap=(a:number,b:number)=>{
  const r=rgb[a*3]!-rgb[b*3]!,g=rgb[a*3+1]!-rgb[b*3+1]!,l=rgb[a*3+2]!-rgb[b*3+2]!;
  return r*r+g*g+l*l;
 };
 const inside=(x:number,y:number)=>x>=0&&y>=0&&x<cols&&y<rows;
 const sides=[[1,0],[-1,0],[0,1],[0,-1]] as const;
 function seam(x:number,y:number,ox:number,oy:number){
  let sum=0;
  for(const [sx,sy] of sides){
   const nx=x+sx,ny=y+sy;
   if(!inside(nx,ny)||!inside(nx+ox,ny+oy))continue;
   const n=ny*cols+nx,mine=(ny+oy)*cols+nx+ox,tx=dx[n]!,ty=dy[n]!;
   if(!hole[n]){sum+=gap(mine,n)*2;continue;}
   if(tx===ox&&ty===oy)continue;
   sum+=gap(mine,(ny+ty)*cols+nx+tx)+30;
   if(inside(x+tx,y+ty))sum+=gap((y+oy)*cols+x+ox,(y+ty)*cols+x+tx);
  }
  return sum;
 }
 for(let pass=0;pass<2;pass++)for(const p of cells){
  const x=p%cols,y=p/cols|0;
  let best=-1;
  for(const [sx,sy] of sides){
   const n=(y+sy)*cols+x+sx;
   if(!inside(x+sx,y+sy)||!hole[n])continue;
   const ox=dx[n]!,oy=dy[n]!;
   if(ox===dx[p]&&oy===dy[p])continue;
   if(!inside(x+ox,y+oy)||!valid[(y+oy)*cols+x+ox])continue;
   if(best<0)best=seam(x,y,dx[p]!,dy[p]!);
   const value=seam(x,y,ox,oy);
   if(value<best){best=value;dx[p]=ox;dy[p]=oy;}
  }
 }
 return {dx,dy};
}
