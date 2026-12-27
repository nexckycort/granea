import {withResources} from '../render/resources';
import {AlphaType,type SkImage} from '@shopify/react-native-skia';
import {chooseSources,colorTexture,guideTexture,makeLevels,settleOffsets,startMatches,type Matches,type Offsets} from './erase';
import {distanceInside,type Field} from './field';
import {makeImage,pixelsOf,runShader} from './raster';

const patchSearch=(radius:number)=>`
uniform shader target;
uniform shader source;
uniform shader guide;
uniform shader matches;
uniform float2 size;
uniform float jump;
uniform float reach;
uniform float seed;
bool within(float2 p){return p.x>0.&&p.y>0.&&p.x<size.x&&p.y<size.y;}
float2 matchAt(float2 p){
 float3 code=floor(float3(matches.eval(p).rgb)*255.+.5);
 return code.xy*4.+float2(mod(code.z,4.),floor(code.z/4.))-511.5;
}
float mismatch(float2 p,float2 q){
 float sum=0.;
 float weight=0.;
 for(int y=-${radius};y<=${radius};y++)for(int x=-${radius};x<=${radius};x++){
  float2 at=p+float2(float(x),float(y));
  if(within(at)){
   float trust=float(guide.eval(at).g);
   float3 d=float3(target.eval(at).rgb)-float3(source.eval(q+float2(float(x),float(y))).rgb);
   sum+=trust*dot(d,d);
   weight+=trust;
  }
 }
 return weight>0.?sum/weight:1e3;
}
bool usable(float2 q){return within(q)&&guide.eval(q).r>.5;}
float2 random(float2 p,float n){
 float3 q=fract(float3(p.xyx)*float3(.1031,.1030,.0973)+seed*.137+n*.311);
 q+=dot(q,q.yzx+33.33);
 return fract((q.xx+q.yz)*q.zy)*2.-1.;
}
half4 main(float2 p){
 if(guide.eval(p).b<.5)return matches.eval(p);
 float2 best=matchAt(p);
 float score=mismatch(p,best);
 for(int i=0;i<7;i++){
  float2 q=float2(-1.);
  if(i<4){
   float2 side=i==0?float2(jump,0.):i==1?float2(-jump,0.):i==2?float2(0.,jump):float2(0.,-jump);
   if(within(p+side)&&guide.eval(p+side).b>.5)q=matchAt(p+side)-side;
  }else q=best+floor(random(p,float(i))*reach/float((i-4)*(i-4)*2+1)+.5);
  if(usable(q)&&(q.x!=best.x||q.y!=best.y)){
   float value=mismatch(p,q);
   if(value<score){score=value;best=q;}
  }
 }
 float2 code=floor(best)+512.;
 float2 high=floor(code/4.);
 float2 low=code-high*4.;
 return half4(half3(float3(high,low.x+low.y*4.)/255.),1.);
}`;

const vote=(radius:number)=>`
uniform shader target;
uniform shader source;
uniform shader guide;
uniform shader matches;
uniform float2 size;
half4 main(float2 p){
 if(guide.eval(p).b<.5)return target.eval(p);
 float3 sum=float3(0.);
 float total=0.;
 for(int y=-${radius};y<=${radius};y++)for(int x=-${radius};x<=${radius};x++){
  float2 step=float2(float(x),float(y));
  float2 at=p+step;
  if(at.x>0.&&at.y>0.&&at.x<size.x&&at.y<size.y){
   float3 info=float3(guide.eval(at).rgb);
   if(info.b>.5){
    float3 code=floor(float3(matches.eval(at).rgb)*255.+.5);
    float2 q=code.xy*4.+float2(mod(code.z,4.),floor(code.z/4.))-511.5;
    float weight=info.g*exp(-.35*dot(step,step));
    sum+=weight*float3(source.eval(q-step).rgb);
    total+=weight;
   }
  }
 }
 return half4(half3(sum/total),1.);
}`;

const pause=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});

/** Finds where to copy each cell of the hole from. `undefined` when nothing around it is usable. */
export async function completeHole(field:Field,cancelled:()=>boolean):Promise<Offsets|undefined>{
 const levels=makeLevels(field);
 let coarse:Matches|undefined;
 for(let index=levels.length-1;index>=0;index--){
  const level=levels[index]!,{cols,rows}=level,first=!coarse,last=index===0;
  const chosen=chooseSources(level,last&&!first?2:3);
  if(!chosen)return;
  const {radius,valid}=chosen;
  const start=startMatches(level,valid,coarse);
  const texture=(data:Uint8Array)=>withResources(own=>makeImage(own,data,cols,rows,AlphaType.Opaque));
  const wide=Math.max(cols,rows);
  // Pairs of neighbour distance and random reach.
  const passes=first?[[1,wide],[1,wide/2],[2,wide/4],[1,5]]:last?[[1,3],[1,1]]:[[1,8],[2,3]];
  const kept:SkImage[]=[];
  try{
   const depth=distanceInside(level.hole,cols,rows);
   const source=texture(colorTexture(level));
   let guide=texture(guideTexture(level,valid,depth));
   kept.push(source,guide);
   let target=source,matches=texture(start);
   kept.push(matches);
   // The coarsest level grows inwards one ring at a time, so the fill continues what touches the hole
   // instead of an average of everything around it.
   const rings=first?depth.reduce((most,value)=>Math.max(most,value),0):0;
   const rounds=first?rings+5:last?2:4;
   for(let round=0;round<rounds;round++){
    if(round<=rings&&first){
     guide=texture(guideTexture(level,valid,depth,round<rings?round+1:Infinity));
     kept.push(guide);
    }
    for(const [jump,reach] of passes){
     matches=runShader(patchSearch(radius),[cols,rows,jump!,reach!,round*7+jump!+reach!%11],[target,source,guide,matches],cols,rows);
     kept.push(matches);
    }
    target=runShader(vote(radius),[cols,rows],[target,source,guide,matches],cols,rows);
    kept.push(target);
    await pause();
    if(cancelled())return;
   }
   const data=pixelsOf(matches);
   if(last)return settleOffsets(level,valid,data);
   coarse={cols,rows,hole:level.hole,data};
  }finally{for(const image of kept)image.dispose();}
 }
}
