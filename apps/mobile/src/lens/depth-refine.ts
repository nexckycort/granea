import type {Raster} from '../cutout/mask-math';
import type {DepthMap} from './depth';

/** Side of the blocks that say where a map has an edge. */
const block=4;
const radius=6;
/** Steps of nearness smaller than this are slopes, which need no edge. */
const step=.08*255;
/** Weight of each place around the one being refined, row by row. Every second place is read. */
const side=radius+1;
const weights=Float64Array.from({length:side*side},(_,i)=>1/(4+(i%side*2-radius)**2+(Math.floor(i/side)*2-radius)**2));

type Blocks={columns:number;rows:number;from:Uint8Array;to:Uint8Array};
/** Nearest and farthest value of each block and the eight around it. */
function extremes({width,height,data}:DepthMap):Blocks{
 const columns=Math.ceil(width/block),rows=Math.ceil(height/block),count=columns*rows;
 const low=new Uint8Array(count),high=new Uint8Array(count);
 for(let row=0,at=0;row<rows;row++)for(let column=0;column<columns;column++,at++){
  const left=column*block,right=Math.min(width,left+block),bottom=Math.min(height,(row+1)*block);
  let least=255,most=0;
  for(let y=row*block;y<bottom;y++)for(let i=y*width+left,end=y*width+right;i<end;i++){
   const value=data[i];
   if(value<least)least=value;
   if(value>most)most=value;
  }
  low[at]=least;high[at]=most;
 }
 const from=new Uint8Array(count),to=new Uint8Array(count);
 for(let row=0,at=0;row<rows;row++)for(let column=0;column<columns;column++,at++){
  let least=255,most=0;
  for(let r=Math.max(0,row-1);r<=Math.min(rows-1,row+1);r++)for(let c=Math.max(0,column-1);c<=Math.min(columns-1,column+1);c++){
   const other=r*columns+c;
   if(low[other]<least)least=low[other];
   if(high[other]>most)most=high[other];
  }
  from[at]=least;to[at]=most;
 }
 return {columns,rows,from,to};
}

/** Whether the refined block or one around it can hold a step that needs rounding. The rest keep the values of the map. */
function mayHaveSteps({columns,rows,from,to}:Blocks,row:number,column:number){
 const at=row*columns+column;
 if(to[at]-from[at]>=step/2)return true;
 for(let r=Math.max(0,row-1);r<=Math.min(rows-1,row+1);r++)for(let c=Math.max(0,column-1);c<=Math.min(columns-1,column+1);c++){
  const other=r*columns+c;
  if(to[other]-from[other]>=step)return true;
 }
 return false;
}

/** Rounds the steps of one place that a refined edge has. */
function* smoothEdges({width,height}:DepthMap,data:Uint8Array,blocks:Blocks):Generator<undefined,Uint8Array>{
 const output=data.slice(),{columns,rows}=blocks;
 for(let row=0;row<rows;row++){
  const top=Math.max(1,row*block),bottom=Math.min(height-1,(row+1)*block);
  for(let column=0;column<columns;column++){
   if(!mayHaveSteps(blocks,row,column))continue;
   const left=Math.max(1,column*block),right=Math.min(width-1,(column+1)*block);
   for(let y=top;y<bottom;y++)for(let i=y*width+left,end=y*width+right;i<end;i++){
    const up=data[i-width],down=data[i+width],before=data[i-1],after=data[i+1],own=data[i];
    let least=own,most=own;
    if(up<least)least=up;else if(up>most)most=up;
    if(down<least)least=down;else if(down>most)most=down;
    if(before<least)least=before;else if(before>most)most=before;
    if(after<least)least=after;else if(after>most)most=after;
    if(most-least<step/2)continue;
    output[i]=Math.round((own*4+(up+down+before+after)*2+data[i-width-1]+data[i-width+1]+data[i+width-1]+data[i+width+1])/16);
   }
  }
  if(row%16===15)yield;
 }
 return output;
}

/** The refined nearness of one place, whose surroundings go from `from` to `to`. */
function refined(data:Uint8Array,pixels:Uint8Array,width:number,height:number,x:number,y:number,from:number,to:number){
 const range=to-from,own=data[y*width+x];
 // Places outside the photo are left out, always in steps of two from the first one.
 const firstRow=y<radius?(radius-y+1)>>1:0,lastRow=Math.min(radius,(height-1-y+radius)>>1);
 const firstColumn=x<radius?(radius-x+1)>>1:0,lastColumn=Math.min(radius,(width-1-x+radius)>>1);
 // Sums of both sides: weight, nearness, red, green, blue.
 let middle=0;
 let nw=0,nd=0,nr=0,ng=0,nb=0,fw=0,fd=0,fr=0,fg=0,fb=0;
 for(let row=firstRow;row<=lastRow;row++){
  let at=(y+row*2-radius)*width+x+firstColumn*2-radius;
  for(let slot=row*side+firstColumn,end=row*side+lastColumn;slot<=end;slot++,at+=2){
   const value=data[at],share=(value-from)/range;
   if(share>.7){
    const weight=weights[slot],p=at*4;
    nw+=weight;nd+=weight*value;nr+=weight*pixels[p];ng+=weight*pixels[p+1];nb+=weight*pixels[p+2];
   }else if(share<.3){
    const weight=weights[slot],p=at*4;
    fw+=weight;fd+=weight*value;fr+=weight*pixels[p];fg+=weight*pixels[p+1];fb+=weight*pixels[p+2];
   }else middle++;
  }
 }
 if(!nw||!fw)return own;
 // An edge leaves few places halfway. Many of them mean a surface that leans away, such as a shoulder or a field.
 const total=(lastRow-firstRow+1)*(lastColumn-firstColumn+1);
 const edge=Math.min(1,Math.max(0,(.36-middle/total)/.14));
 if(!edge)return own;
 const near=nd/nw,far=fd/fw,p=(y*width+x)*4;
 const r=nr/nw-fr/fw,g=ng/nw-fg/fw,b=nb/nw-fb/fw,contrast=r*r+g*g+b*b;
 const place=(own-far)/(near-far);
 const color=((pixels[p]-fr/fw)*r+(pixels[p+1]-fg/fw)*g+(pixels[p+2]-fb/fw)*b)/Math.max(1,contrast);
 // Similar colours on both sides say nothing, so the ramp is only cut in the middle.
 const trust=Math.min(1,contrast/2500)*.7;
 const mixed=place*(1-trust)+Math.min(1.2,Math.max(-.2,color))*trust;
 const share=Math.min(1,Math.max(0,(mixed-.35)/.3));
 return Math.round(own+(far+(near-far)*share*share*(3-2*share)-own)*edge);
}

/**
 * Moves the edges of a map onto the edges of the photo. The model works at a lower resolution, so between a subject and
 * its background it draws a ramp of distances that nothing in the scene has. Blurring by that ramp leaves an outline.
 * Here every place on a ramp joins the side its colour belongs to, and strands of hair keep a share of both.
 * Blocks without a ramp are skipped whole. It yields so callers stay responsive.
 */
export function* refineDepth(map:DepthMap,{pixels}:Raster):Generator<undefined,DepthMap>{
 const {width,height,data}=map,output=data.slice(),blocks=extremes(map);
 for(let row=0,at=0;row<blocks.rows;row++){
  const top=row*block,bottom=Math.min(height,top+block);
  for(let column=0;column<blocks.columns;column++,at++){
   const from=blocks.from[at],to=blocks.to[at];
   if(to-from<step)continue;
   const left=column*block,right=Math.min(width,left+block);
   for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)output[y*width+x]=refined(data,pixels,width,height,x,y,from,to);
  }
  if(row%4===3)yield;
 }
 return {width,height,data:yield* smoothEdges(map,output,blocks)};
}
