import type {Face} from '../makeup/face';
import {certainty,type ConfidenceMask} from './confidence';
import type {Base,Point} from './cutout-model';
import {cleanRegions,colorEvidence,colorFeatures,neighborLinks,palette,relax,signedDistance,squaredDistance,type Raster} from './mask-math';

/** Long edge of the copy that is analysed. Finer detail comes from the shader, which follows photo edges. */
export const maskEdge=256;

export type Segmentation={
 /** Signed distance field, see `signedDistance`. */
 mask:Uint8Array;
 /** Share of the photo inside the mask. */
 coverage:number;
 /** True when the colours of both sides overlap or almost nothing was found, so the user should check it. */
 doubtful:boolean;
 /** True when a trained model found the shape, false when it comes from colour and contrast alone. */
 detected:boolean;
};

const gaussian=(x:number,y:number,cx:number,cy:number,rx:number,ry:number)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2)/2);

/** Probability that a place belongs to the subject before looking at colours. */
function subjectPrior(width:number,height:number,points:readonly Point[],face?:Face|null){
 const prior=new Float32Array(width*height);
 const marked=points.filter(point=>point.include);
 let head:{x:number;y:number;w:number;h:number}|undefined;
 if(face){
  const xs=face.outline.filter((_,i)=>i%2===0),ys=face.outline.filter((_,i)=>i%2===1);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys,...face.brows.flat().filter((_,i)=>i%2===1)),bottom=Math.max(...ys);
  head={x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top};
 }
 for(let row=0,i=0;row<height;row++)for(let column=0;column<width;column++,i++){
  const x=(column+.5)/width,y=(row+.5)/height;
  let value=gaussian(x,y,.5,.56,.21,.27)*.9;
  if(head){
   // Shoulders spread from about one head width at the chin to three below it.
   const below=(y-head.y-head.h*.45)/head.h;
   const reach=head.w*(.5+Math.min(1,Math.max(0,below)));
   const body=below>0?Math.exp(-(((x-head.x)/reach)**4)):0;
   value=Math.max(value*.35,gaussian(x,y,head.x,head.y-head.h*.08,head.w*.55,head.h*.6),body*.9);
  }
  for(const point of marked)value=Math.max(value,gaussian(x,y,point.x,point.y,.13,.13)*.95);
  prior[i]=value;
 }
 return prior;
}

/** Region of similar colour connected to a control point. The closest colour wins where regions meet. */
function applyPoints(points:readonly Point[],features:Float32Array,width:number,height:number){
 const count=width*height;
 const cost=new Float32Array(count).fill(1),bias=new Float32Array(count),locked=new Uint8Array(count);
 const reach=.16,step=.07,radius=Math.max(2,Math.round(Math.max(width,height)*.012));
 const queue=new Int32Array(count),visited=new Uint8Array(count);
 for(const point of points){
  const cx=Math.min(width-1,Math.floor(point.x*width)),cy=Math.min(height-1,Math.floor(point.y*height)),seed=cy*width+cx;
  const sign=point.include?1:-1;
  visited.fill(0);
  let head=0,tail=0;
  queue[tail++]=seed;visited[seed]=1;
  while(head<tail){
   const i=queue[head++],x=i%width,y=(i-x)/width;
   const color=Math.sqrt(squaredDistance(features,seed,i))/reach;
   const total=color*.6+Math.hypot(x-cx,y-cy)/Math.max(width,height)*.8;
   if(total<cost[i]){cost[i]=total;bias[i]=sign*5*(1-total);}
   const visit=(next:number)=>{
    if(visited[next]||squaredDistance(features,i,next)>step*step||squaredDistance(features,seed,next)>reach*reach)return;
    visited[next]=1;queue[tail++]=next;
   };
   if(x>0)visit(i-1);
   if(x+1<width)visit(i+1);
   if(y>0)visit(i-width);
   if(y+1<height)visit(i+width);
  }
 }
 // The spot under each finger is certain, whatever its colour says. Later points win.
 for(const point of points){
  const cx=Math.min(width-1,Math.floor(point.x*width)),cy=Math.min(height-1,Math.floor(point.y*height));
  for(let y=Math.max(0,cy-radius);y<=Math.min(height-1,cy+radius);y++)for(let x=Math.max(0,cx-radius);x<=Math.min(width-1,cx+radius);x++){
   if(Math.hypot(x-cx,y-cy)>radius)continue;
   const i=y*width+x;
   bias[i]=point.include?12:-12;locked[i]=point.include?1:2;
  }
 }
 return {bias,locked};
}

/** Smooth area connected to the top edge, allowing slow gradients such as a sunset. */
export function floodSky({width,height,pixels}:Raster,features:Float32Array){
 const count=width*height;
 const sky=new Float32Array(count),queue=new Int32Array(count);
 const plausible=(i:number)=>{
  const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
  return !(g>r+12&&g>b+8);
 };
 const smooth=(i:number)=>{
  const x=i%width;
  let change=0;
  if(x>0&&x+1<width)change+=squaredDistance(features,i-1,i+1);
  if(i>=width&&i+width<count)change+=squaredDistance(features,i-width,i+width);
  return change<.0045;
 };
 let head=0,tail=0;
 const visit=(i:number)=>{if(!sky[i]&&plausible(i)&&smooth(i)){sky[i]=1;queue[tail++]=i;}};
 for(let x=0;x<width;x++)visit(x);
 while(head<tail){
  const i=queue[head++],x=i%width;
  const step=(next:number)=>{if(squaredDistance(features,i,next)<.0016)visit(next);};
  if(x>0)step(i-1);
  if(x+1<width)step(i+1);
  if(i>=width)step(i-width);
  if(i+width<count)step(i+width);
 }
 return {sky,area:tail/count};
}

function skyStart(raster:Raster,features:Float32Array,bias:Float32Array){
 const {width,height}=raster;
 const {sky,area}=floodSky(raster,features);
 const marked=bias.some(value=>value>0);
 if(area<.015&&!marked)return;
 let horizon=0;
 for(let y=0;y<height;y++){
  let row=0;
  for(let x=0;x<width;x++)row+=sky[y*width+x];
  if(row>width*.03)horizon=y;
 }
 const place=new Float32Array(width*height);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  place[i]=y>horizon+height*.02?-3.5:.8-1.4*y/height+(sky[i]?1.5:-.5);
 }
 return {weight:sky,place,importance:undefined};
}

function subjectStart({width,height}:Raster,points:readonly Point[],face?:Face|null){
 const weight=subjectPrior(width,height,points,face);
 const place=new Float32Array(weight.length),importance=new Float32Array(weight.length);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  place[i]=2.6*weight[i]-1.3;
  // The bottom edge is left out because people usually leave the frame there.
  importance[i]=Math.min(x,width-1-x,y)<Math.max(width,height)*.05?4:1;
 }
 return {weight,place,importance};
}

/** The model already knows where things are. Colours only settle the places it is unsure about. */
function detectedStart({confidence}:ConfidenceMask){
 const weight=new Float32Array(confidence.length),place=new Float32Array(confidence.length);
 for(let i=0;i<weight.length;i++){
  weight[i]=confidence[i]/255;
  // Limited so that the points of the user, which add up to 5, still win over a confident model.
  place[i]=Math.max(-3.5,Math.min(3.5,2*Math.log((weight[i]+.01)/(1.01-weight[i]))));
 }
 return {weight,place,importance:undefined};
}

/**
 * Turns the model's mask into the final one, following photo edges and the user's points. Without a
 * model it works from colour and contrast and knows nothing about what objects are: the
 * subject is what sits near the centre, the detected face or the user's points and differs from the
 * borders, and the sky is the smooth area reaching the top. It yields between phases so callers can
 * keep the interface responsive.
 */
export function* segmentation(raster:Raster,base:Base,points:readonly Point[],face?:Face|null,detected?:ConfidenceMask):Generator<undefined,Segmentation>{
 const {width,height}=raster,count=width*height;
 const features=colorFeatures(raster);
 const colors=palette(raster,features);
 yield;
 const links=neighborLinks(features,width,height);
 const {bias,locked}=applyPoints(points,features,width,height);
 yield;
 // Hair has no colour of its own to look for, so without a model only the user can point at it.
 const start=detected?detectedStart(detected):base==='hair'?detectedStart({width,height,confidence:new Uint8Array(count)}):base==='sky'?skyStart(raster,features,bias):subjectStart(raster,points,face);
 if(!start)return {mask:new Uint8Array(count),coverage:0,doubtful:true,detected:false};
 const weight=start.weight;
 for(let i=0;i<count;i++)if(bias[i])weight[i]=Math.max(0,Math.min(1,weight[i]+bias[i]/5));
 const belief=new Float32Array(count),evidence=new Float32Array(count);
 let typical=new Float32Array(0);
 const colorShare=detected?.25:1,rounds=detected?1:3;
 for(let round=0;round<rounds;round++){
  typical=colorEvidence(colors,weight,start.importance);
  for(let i=0;i<count;i++)evidence[i]=colorShare*typical[colors.color[i]]+start.place[i]+bias[i];
  relax(belief,evidence,links,width,8);
  for(let i=0;i<count;i++)weight[i]=(belief[i]+1)/2;
  yield;
 }
 const inside=new Uint8Array(count);
 for(let i=0;i<count;i++)inside[i]=locked[i]?Number(locked[i]===1):Number(belief[i]>0);
 cleanRegions(inside,locked,width,detected||base!=='subject'?.01:.12);
 // How much more typical of its own side each side's colours are, averaged so a small subject counts as much.
 let area=0,insideFit=0,outsideFit=0;
 for(let i=0;i<count;i++){
  const value=typical[colors.color[i]];
  if(inside[i]){area++;insideFit+=value;}else outsideFit-=value;
 }
 // Smooth walls can look like an overcast sky. Keep the candidate editable,
 // but require a substantial patch of blue before treating it as confident.
 let blue=0;
 if(base==='sky')for(let i=0;i<count;i++){
  const offset=i*4;
  if(inside[i]&&raster.pixels[offset+2]>raster.pixels[offset]+12&&raster.pixels[offset+2]>=raster.pixels[offset+1])blue++;
 }
 const uncertainSky=base==='sky'&&blue<area*.15;
 const coverage=area/count;
 if(detected){
  yield;
  // The sky model can take a plain wall for sky, and then it tends to fill the whole photo.
  const doubtful=coverage<.002||base==='sky'&&coverage>.9||!points.length&&certainty(detected).mean<.8;
  return {mask:signedDistance(inside,width),coverage,doubtful,detected:true};
 }
 const separation=insideFit/Math.max(1,area)+outsideFit/Math.max(1,count-area);
 yield;
 return {mask:signedDistance(inside,width),coverage,doubtful:uncertainSky||coverage<.01||coverage>.9||separation<3,detected:false};
}
