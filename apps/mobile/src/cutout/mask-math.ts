/** A small RGBA copy of the photo, opaque and row by row. */
export type Raster={width:number;height:number;pixels:Uint8Array};

/** Mask bytes hold a signed distance to the edge in mask texels: positive inside, 128 on the edge. */
export const distanceScale=16;
export const edgeValue=128;

/** Luma and two opponent colour axes, interleaved. Luma weighs less so shading splits objects less often. */
export function colorFeatures({width,height,pixels}:Raster){
 const features=new Float32Array(width*height*3);
 for(let i=0,p=0,f=0;i<width*height;i++,p+=4,f+=3){
  const r=pixels[p]/255,g=pixels[p+1]/255,b=pixels[p+2]/255;
  features[f]=(.299*r+.587*g+.114*b)*.7;
  features[f+1]=r-g;
  features[f+2]=(r+g)/2-b;
 }
 return features;
}

export function squaredDistance(features:Float32Array,a:number,b:number){
 const x=features[a*3]-features[b*3],y=features[a*3+1]-features[b*3+1],z=features[a*3+2]-features[b*3+2];
 return x*x+y*y+z*z;
}

const maxColors=900;
const bandwidth=.05;
/**
 * Groups the photo into at most 900 colours. Densities are then compared between colours instead of
 * pixels, which keeps every refinement round cheap in Hermes.
 */
export function palette(raster:Raster,features:Float32Array){
 const count=raster.width*raster.height;
 const color=new Uint16Array(count);
 let used=0;
 for(const levels of [16,12,8]){
  const slots=new Int16Array(levels**3).fill(-1);
  used=0;
  for(let i=0,p=0;i<count;i++,p+=4){
   const level=(offset:number)=>raster.pixels[p+offset]*levels>>8;
   const slot=(level(0)*levels+level(1))*levels+level(2);
   if(slots[slot]<0)slots[slot]=used++;
   color[i]=slots[slot];
  }
  if(used<=maxColors)break;
 }
 const mean=new Float32Array(used*3),size=new Float32Array(used);
 for(let i=0;i<count;i++){
  const c=color[i];
  size[c]++;
  for(let k=0;k<3;k++)mean[c*3+k]+=features[i*3+k];
 }
 for(let c=0;c<used;c++)for(let k=0;k<3;k++)mean[c*3+k]/=size[c];
 const kernel=new Float32Array(used*used);
 for(let a=0;a<used;a++)for(let b=a;b<used;b++){
  kernel[a*used+b]=kernel[b*used+a]=Math.exp(-squaredDistance(mean,a,b)/(2*bandwidth**2));
 }
 return {color,used,kernel};
}
export type Palette=ReturnType<typeof palette>;

/** Log ratio of how typical each colour is of the inside (`weight`) and of the outside (`1-weight`). */
export function colorEvidence({color,used,kernel}:Palette,weight:Float32Array,importance?:Float32Array){
 const inside=new Float32Array(used),outside=new Float32Array(used);
 let insideTotal=1e-3,outsideTotal=1e-3;
 for(let i=0;i<color.length;i++){
  const w=weight[i],scale=importance?importance[i]:1;
  inside[color[i]]+=w;insideTotal+=w;
  outside[color[i]]+=(1-w)*scale;outsideTotal+=(1-w)*scale;
 }
 const evidence=new Float32Array(used);
 for(let a=0;a<used;a++){
  let i=0,o=0;
  for(let b=0;b<used;b++){
   const k=kernel[a*used+b];
   i+=k*inside[b];o+=k*outside[b];
  }
  evidence[a]=Math.max(-4,Math.min(4,Math.log((i/insideTotal+.002)/(o/outsideTotal+.002))));
 }
 return evidence;
}

/** Links between neighbours, close to 1 on flat areas and close to 0 across colour edges. */
export function neighborLinks(features:Float32Array,width:number,height:number){
 const right=new Float32Array(width*height),down=new Float32Array(width*height);
 let total=0;
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  if(x+1<width)total+=right[i]=squaredDistance(features,i,i+1);
  if(y+1<height)total+=down[i]=squaredDistance(features,i,i+width);
 }
 const scale=1/(2*Math.max(total/(2*width*height),2e-5));
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  right[i]=x+1<width?Math.exp(-right[i]*scale):0;
  down[i]=y+1<height?Math.exp(-down[i]*scale):0;
 }
 return {right,down};
}

/** Lets connected pixels agree on a side. `belief` runs from -1 (outside) to 1 (inside). */
export function relax(belief:Float32Array,evidence:Float32Array,links:ReturnType<typeof neighborLinks>,width:number,sweeps:number){
 const {right,down}=links,count=belief.length;
 for(let sweep=0;sweep<sweeps;sweep++){
  const forward=sweep%2===0;
  for(let n=0;n<count;n++){
   const i=forward?n:count-1-n;
   let sum=right[i]*(i+1<count?belief[i+1]:0)+down[i]*(i+width<count?belief[i+width]:0);
   if(i>0)sum+=right[i-1]*belief[i-1];
   if(i>=width)sum+=down[i-width]*belief[i-width];
   const value=evidence[i]+1.8*sum;
   belief[i]=value/(1+Math.abs(value));
  }
 }
}

/**
 * Drops islands and fills holes that are small next to the photo or, for islands, next to the largest
 * piece. Areas containing a control point (`locked`) always stay as the user marked them.
 */
export function cleanRegions(inside:Uint8Array,locked:Uint8Array,width:number,islandShare:number){
 const count=inside.length;
 const seen=new Uint8Array(count),queue=new Int32Array(count);
 const regions:{pixels:Int32Array;value:number;locked:boolean}[]=[];
 let largest=0;
 for(let start=0;start<count;start++){
  if(seen[start])continue;
  const value=inside[start];
  let head=0,tail=0,hasLock=false;
  queue[tail++]=start;seen[start]=1;
  const visit=(i:number)=>{if(!seen[i]&&inside[i]===value){seen[i]=1;queue[tail++]=i;}};
  while(head<tail){
   const i=queue[head++],x=i%width;
   if(locked[i])hasLock=true;
   if(x>0)visit(i-1);
   if(x+1<width)visit(i+1);
   if(i>=width)visit(i-width);
   if(i+width<count)visit(i+width);
  }
  if(value)largest=Math.max(largest,tail);
  regions.push({pixels:queue.slice(0,tail),value,locked:hasLock});
 }
 for(const region of regions){
  const limit=region.value?Math.max(count*.002,largest*islandShare):count*.002;
  if(!region.locked&&region.pixels.length<limit)for(const i of region.pixels)inside[i]=region.value?0:1;
 }
}

function distanceTo(inside:Uint8Array,value:number,width:number){
 const count=inside.length,height=count/width;
 const distance=new Float32Array(count);
 for(let i=0;i<count;i++)distance[i]=inside[i]===value?0:1e4;
 const pull=(i:number,from:number,step:number)=>{if(distance[from]+step<distance[i])distance[i]=distance[from]+step;};
 const pass=(direction:1|-1)=>{
  for(let n=0;n<count;n++){
   const i=direction===1?n:count-1-n,x=i%width,y=(i-x)/width;
   const side=direction===1?x>0:x+1<width,row=direction===1?y>0:y+1<height,other=direction===1?x+1<width:x>0;
   if(side)pull(i,i-direction,1);
   if(row){
    pull(i,i-direction*width,1);
    if(side)pull(i,i-direction*(width+1),1.4);
    if(other)pull(i,i-direction*(width-1),1.4);
   }
  }
 };
 pass(1);pass(-1);
 return distance;
}

/** The distance field lets the shader move and soften the edge at any output size. */
export function signedDistance(inside:Uint8Array,width:number){
 const toOutside=distanceTo(inside,0,width),toInside=distanceTo(inside,1,width);
 const mask=new Uint8Array(inside.length);
 for(let i=0;i<mask.length;i++){
  const distance=inside[i]?toOutside[i]-.5:.5-toInside[i];
  mask[i]=Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));
 }
 return mask;
}
