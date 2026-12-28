/** Working copy of a region: planar RGB in 0–255 plus the cells that must be replaced. */
export type Field={cols:number;rows:number;rgb:Float32Array;hole:Uint8Array};

export function makeField(rgba:Uint8Array,mask:Uint8Array,cols:number,rows:number):Field{
 const count=cols*rows,rgb=new Float32Array(count*3),hole=new Uint8Array(count);
 for(let i=0;i<count;i++){
  rgb[i*3]=rgba[i*4]!;rgb[i*3+1]=rgba[i*4+1]!;rgb[i*3+2]=rgba[i*4+2]!;
  hole[i]=mask[i]!>2?1:0;
 }
 return {cols,rows,rgb,hole};
}

export type Bounds={left:number;top:number;right:number;bottom:number};
/** Inclusive bounds of the hole, or nothing when it is empty. */
export function holeBounds({cols,rows,hole}:Field):Bounds|undefined{
 let left=cols,top=rows,right=-1,bottom=-1;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(hole[y*cols+x]){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 return right<0?undefined:{left,top,right,bottom};
}

export function cellsOf(mask:Uint8Array){
 const output:number[]=[];
 for(let i=0;i<mask.length;i++)if(mask[i])output.push(i);
 return output;
}

/** Chebyshev distance to the nearest zero cell, in two passes. Plain loops: Hermes has no JIT. */
export function distanceInside(mask:Uint8Array,cols:number,rows:number){
 const distance=new Float32Array(mask.length);
 for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
  if(!mask[i])continue;
  let value=1e4;
  if(x>0)value=Math.min(value,distance[i-1]!);
  if(y>0){
   value=Math.min(value,distance[i-cols]!);
   if(x>0)value=Math.min(value,distance[i-cols-1]!);
   if(x<cols-1)value=Math.min(value,distance[i-cols+1]!);
  }
  distance[i]=value+1;
 }
 for(let y=rows-1,i=mask.length-1;y>=0;y--)for(let x=cols-1;x>=0;x--,i--){
  if(!mask[i])continue;
  let value=distance[i]!-1;
  if(x<cols-1)value=Math.min(value,distance[i+1]!);
  if(y<rows-1){
   value=Math.min(value,distance[i+cols]!);
   if(x>0)value=Math.min(value,distance[i+cols-1]!);
   if(x<cols-1)value=Math.min(value,distance[i+cols+1]!);
  }
  distance[i]=value+1;
 }
 return distance;
}

/** Half-size copy. Colors come from known cells only, so the object does not leak into them. */
export function shrinkField({cols,rows,rgb,hole}:Field):Field{
 const w=Math.ceil(cols/2),h=Math.ceil(rows/2);
 const output:Field={cols:w,rows:h,rgb:new Float32Array(w*h*3),hole:new Uint8Array(w*h)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const first=y*2*cols+x*2,cells=[first];
  if(x*2+1<cols)cells.push(first+1);
  if(y*2+1<rows){
   cells.push(first+cols);
   if(x*2+1<cols)cells.push(first+cols+1);
  }
  const known=cells.filter(i=>!hole[i]);
  output.hole[y*w+x]=known.length<cells.length?1:0;
  const from=known.length?known:cells;
  for(let c=0;c<3;c++)output.rgb[(y*w+x)*3+c]=from.reduce((sum,i)=>sum+rgb[i*3+c]!,0)/from.length;
 }
 return output;
}

/** Distance of each cell to the hole, which is zero inside it. */
export function distanceOutside({cols,rows,hole}:Field){
 const known=new Uint8Array(hole.length);
 for(let i=0;i<known.length;i++)known[i]=hole[i]?0:1;
 return distanceInside(known,cols,rows);
}
