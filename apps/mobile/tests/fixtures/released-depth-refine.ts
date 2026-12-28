import type {Raster} from '../../src/cutout/mask-math';
import type {DepthMap} from '../../src/lens/depth';

// Frozen copy of the released code. Stored maps came from it, so it must not change.

/** Side of the blocks that say where a map has an edge. */
const block=4;
const radius=6;
/** Steps of nearness smaller than this are slopes, which need no edge. */
const step=.08*255;

/** Nearest and farthest value around each block. */
function extremes({width,height,data}:DepthMap){
 const columns=Math.ceil(width/block),rows=Math.ceil(height/block);
 const low=new Uint8Array(columns*rows).fill(255),high=new Uint8Array(columns*rows);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const at=(y/block|0)*columns+(x/block|0),value=data[i];
  if(value<low[at])low[at]=value;
  if(value>high[at])high[at]=value;
 }
 return (x:number,y:number)=>{
  const column=x/block|0,row=y/block|0;
  let from=255,to=0;
  for(let r=Math.max(0,row-1);r<=Math.min(rows-1,row+1);r++)for(let c=Math.max(0,column-1);c<=Math.min(columns-1,column+1);c++){
   const at=r*columns+c;
   if(low[at]<from)from=low[at];
   if(high[at]>to)to=high[at];
  }
  return [from,to] as const;
 };
}

/** Rounds the steps of one place that a refined edge has. */
function* smoothEdges({width,height}:DepthMap,data:Uint8Array):Generator<undefined,Uint8Array>{
 const output=data.slice();
 for(let y=1;y<height-1;y++){
  for(let x=1,i=y*width+1;x<width-1;x++,i++){
   const up=data[i-width],down=data[i+width],left=data[i-1],right=data[i+1],own=data[i];
   if(Math.max(up,down,left,right,own)-Math.min(up,down,left,right,own)<step/2)continue;
   output[i]=Math.round((own*4+(up+down+left+right)*2+data[i-width-1]+data[i-width+1]+data[i+width-1]+data[i+width+1])/16);
  }
  if(y%64===63)yield;
 }
 return output;
}

/**
 * Moves the edges of a map onto the edges of the photo. The model works at a lower resolution, so between a subject and
 * its background it draws a ramp of distances that nothing in the scene has. Blurring by that ramp leaves an outline.
 * Here every place on a ramp joins the side its colour belongs to, and strands of hair keep a share of both.
 * It yields so callers stay responsive.
 */
export function* releasedRefineDepth(map:DepthMap,{pixels}:Raster):Generator<undefined,DepthMap>{
 const {width,height,data}=map,output=data.slice(),around=extremes(map);
 for(let y=0,i=0;y<height;y++){
  for(let x=0;x<width;x++,i++){
   const [from,to]=around(x,y),range=to-from;
   if(range<step)continue;
   // Sums of both sides: weight, nearness, red, green, blue.
   let middle=0,total=0;
   let nw=0,nd=0,nr=0,ng=0,nb=0,fw=0,fd=0,fr=0,fg=0,fb=0;
   for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2){
    const cx=x+dx,cy=y+dy;
    if(cx<0||cy<0||cx>=width||cy>=height)continue;
    const at=cy*width+cx,share=(data[at]-from)/range,p=at*4,weight=1/(4+dx*dx+dy*dy);
    total++;
    if(share>.7){nw+=weight;nd+=weight*data[at];nr+=weight*pixels[p];ng+=weight*pixels[p+1];nb+=weight*pixels[p+2];}
    else if(share<.3){fw+=weight;fd+=weight*data[at];fr+=weight*pixels[p];fg+=weight*pixels[p+1];fb+=weight*pixels[p+2];}
    else middle++;
   }
   if(!nw||!fw)continue;
   // An edge leaves few places halfway. Many of them mean a surface that leans away, such as a shoulder or a field.
   const edge=Math.min(1,Math.max(0,(.36-middle/total)/.14));
   if(!edge)continue;
   const near=nd/nw,far=fd/fw,p=i*4;
   const r=nr/nw-fr/fw,g=ng/nw-fg/fw,b=nb/nw-fb/fw,contrast=r*r+g*g+b*b;
   const place=(data[i]-far)/(near-far);
   const color=((pixels[p]-fr/fw)*r+(pixels[p+1]-fg/fw)*g+(pixels[p+2]-fb/fw)*b)/Math.max(1,contrast);
   // Similar colours on both sides say nothing, so the ramp is only cut in the middle.
   const trust=Math.min(1,contrast/2500)*.7;
   const mixed=place*(1-trust)+Math.min(1.2,Math.max(-.2,color))*trust;
   const share=Math.min(1,Math.max(0,(mixed-.35)/.3));
   output[i]=Math.round(data[i]+(far+(near-far)*share*share*(3-2*share)-data[i])*edge);
  }
  if(y%16===15)yield;
 }
 return {width,height,data:yield* smoothEdges(map,output)};
}
