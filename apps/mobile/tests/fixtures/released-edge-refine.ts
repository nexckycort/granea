import {distanceScale,edgeValue,type Raster} from '../../src/cutout/mask-math';
import type {Distances} from '../../src/masks/mask-raster';
import {distanceEdge} from '../../src/masks/mask-shader';

// Frozen copy of the released code. Saved masks came from it, so it must not change.

const encode=(distance:number)=>Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));

function sample({width,height,data}:Distances,x:number,y:number){
 const cx=Math.max(0,Math.min(width-1,x)),cy=Math.max(0,Math.min(height-1,y));
 const left=Math.floor(cx),top=Math.floor(cy),right=Math.min(width-1,left+1),bottom=Math.min(height-1,top+1);
 const fx=cx-left,fy=cy-top;
 return (data[top*width+left]*(1-fx)+data[top*width+right]*fx)*(1-fy)+(data[bottom*width+left]*(1-fx)+data[bottom*width+right]*fx)*fy;
}

export function* releasedRefineEdges(coarse:Distances,colors:Raster,fine:Raster):Generator<undefined,Distances>{
 const {width,height}=fine,data=new Uint8Array(width*height);
 const unit=distanceEdge/Math.max(coarse.width,coarse.height);
 for(let y=0,i=0;y<height;y++){
  for(let x=0;x<width;x++,i++){
   const gx=(x+.5)*coarse.width/width,gy=(y+.5)*coarse.height/height;
   let distance=(sample(coarse,gx-.5,gy-.5)-edgeValue)/distanceScale;
   // Away from the edge the colours cannot change the side a pixel is on.
   if(Math.abs(distance)<3.5){
    let sum=0,total=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
     const cx=Math.floor(gx)+dx,cy=Math.floor(gy)+dy;
     const place=Math.max(0,1-Math.hypot(cx+.5-gx,cy+.5-gy)/2.5);
     if(!place)continue;
     const at=Math.max(0,Math.min(coarse.height-1,cy))*coarse.width+Math.max(0,Math.min(coarse.width-1,cx));
     let difference=0;
     for(let channel=0;channel<3;channel++)difference+=((colors.pixels[at*4+channel]-fine.pixels[i*4+channel])/255)**2;
     const weight=place*place*(Math.exp(-70*difference)+.002);
     sum+=weight*(coarse.data[at]-edgeValue)/distanceScale;
     total+=weight;
    }
    distance=sum/total;
   }
   data[i]=encode(distance*unit);
  }
  if(y%32===31)yield;
 }
 return {width,height,data};
}
