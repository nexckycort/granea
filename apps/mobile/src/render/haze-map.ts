/** Long edge of the copy that haze is estimated on. */
export const hazeMapEdge=160;
export type HazeMap={bytes:Uint8Array;width:number;height:number;airlight:number};

const minRadius=3,guideRadius=8,edgeTolerance=.0015;

/** Separable window over rows, then columns. `line` filters `count` values spaced by `step`. */
function separable(input:Float32Array,width:number,height:number,line:(from:Float32Array,to:Float32Array,start:number,step:number,count:number)=>void){
 const rows=new Float32Array(input.length),output=new Float32Array(input.length);
 for(let y=0;y<height;y++)line(input,rows,y*width,1,width);
 for(let x=0;x<width;x++)line(rows,output,x,width,height);
 return output;
}
const extreme=(input:Float32Array,width:number,height:number,pick:(a:number,b:number)=>number)=>separable(input,width,height,(from,to,start,step,count)=>{
 for(let i=0;i<count;i++){
  let found=from[start+i*step];
  for(let j=Math.max(0,i-minRadius);j<=Math.min(count-1,i+minRadius);j++)found=pick(found,from[start+j*step]);
  to[start+i*step]=found;
 }
});
const average=(input:Float32Array,width:number,height:number)=>separable(input,width,height,(from,to,start,step,count)=>{
 let sum=0,size=0;
 for(let j=0;j<Math.min(guideRadius,count);j++){sum+=from[start+j*step];size++;}
 for(let i=0;i<count;i++){
  if(i+guideRadius<count){sum+=from[start+(i+guideRadius)*step];size++;}
  if(i-guideRadius-1>=0){sum-=from[start+(i-guideRadius-1)*step];size--;}
  to[start+i*step]=sum/size;
 }
});

/**
 * Estimates the veil of haze with the dark channel prior and refines it with a guided filter. Instead of the veil, the
 * map stores a line per area: the veil at the mean brightness, that brightness, and the slope between them. A shader
 * evaluates the line with each full-size pixel, so the veil turns at real edges and leaves no halo, for one extra sample.
 */
export function hazeMap(pixels:ArrayLike<number>,width:number,height:number,scale=255):HazeMap{
 const count=width*height;
 const light=new Float32Array(count),lowest=new Float32Array(count);
 for(let i=0;i<count;i++){
  const r=pixels[i*4]/scale,g=pixels[i*4+1]/scale,b=pixels[i*4+2]/scale;
  light[i]=.2126*r+.7152*g+.0722*b;
  lowest[i]=Math.min(r,g,b);
 }
 // The minimum shrinks bright areas and the maximum gives them back their size, so a hazy sky keeps its veil up to a roof.
 const dark=extreme(extreme(lowest,width,height,Math.min),width,height,Math.max);
 const product=(a:Float32Array,b:Float32Array)=>a.map((value,i)=>value*b[i]);
 const mean=(values:Float32Array)=>average(values,width,height);
 const meanLight=mean(light),meanDark=mean(dark);
 const cross=mean(product(light,dark)),square=mean(product(light,light));
 const slope=new Float32Array(count),offset=new Float32Array(count);
 for(let i=0;i<count;i++){
  slope[i]=(cross[i]-meanLight[i]*meanDark[i])/(square[i]-meanLight[i]**2+edgeTolerance);
  offset[i]=meanDark[i]-slope[i]*meanLight[i];
 }
 const meanSlope=mean(slope),meanOffset=mean(offset);
 const bytes=new Uint8Array(count*4);
 const byte=(value:number)=>Math.round(Math.min(1,Math.max(0,value))*255);
 for(let i=0;i<count;i++){
  bytes[i*4]=byte(meanSlope[i]*meanLight[i]+meanOffset[i]);
  bytes[i*4+1]=byte(meanLight[i]);
  bytes[i*4+2]=byte(meanSlope[i]/2+.5);
  bytes[i*4+3]=255;
 }
 return {bytes,width,height,airlight:airlight(dark,light)};
}

/** Brightness of the haziest half percent. One value for every channel: a tinted one would turn neutral greys. */
function airlight(dark:Float32Array,light:Float32Array){
 const bins=new Uint32Array(256),sums=new Float64Array(256);
 for(let i=0;i<dark.length;i++){
  const bin=Math.min(255,Math.floor(dark[i]*256));
  bins[bin]++;
  sums[bin]+=light[i];
 }
 let size=0,sum=0;
 for(let bin=255;bin>=0&&size<dark.length*.005;bin--){size+=bins[bin];sum+=sums[bin];}
 return Math.min(1,Math.max(.7,sum/Math.max(1,size)));
}
