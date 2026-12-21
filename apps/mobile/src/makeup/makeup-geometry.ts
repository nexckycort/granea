import {clamp} from '../editor/model';
import type {Contour,Face} from './face';

type Point=[number,number];
export const outerLipPoints=20;
export const innerLipPoints=12;
export const eyePoints=12;
export const browPoints=10;
/** The first half of the soft strokes shades (contour), the second half brightens (highlighter). */
export const strokeCount=12;

/**
 * Makeup shapes in face space: photo coordinates with x multiplied by the aspect ratio, so distances
 * are isotropic and every size is a fraction of the face, never of the output.
 */
export type MakeupGeometry={
 box:number[];lipsOuter:number[];lipsInner:number[];lipsBox:number[];
 cheeks:number[];axis:number[];down:number[];strokes:number[];radii:number[];feather:number;
 /** Two rings each, then per eye: bounds, the eyeshadow ellipse, `centre, half height, liner width`, and the liner wing. */
 eyeRings:number[];browRings:number[];eyeBoxes:number[];browBoxes:number[];lids:number[];eyeFrames:number[];wings:number[];
};

const points=(contour:Contour,aspect:number):Point[]=>
 Array.from({length:contour.length/2},(_,index)=>[contour[index*2]!*aspect,contour[index*2+1]!]);
const add=(a:Point,b:Point,scale=1):Point=>[a[0]+b[0]*scale,a[1]+b[1]*scale];
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1];
function centroid(list:Point[]):Point{
 let x=0,y=0;
 for(const point of list){x+=point[0];y+=point[1];}
 return [x/list.length,y/list.length];
}

/** Resamples a closed ring to a fixed number of points spaced evenly along its perimeter. */
export function resampleRing(ring:Point[],count:number):Point[]{
 const lengths=ring.map((point,index)=>{
  const next=ring[(index+1)%ring.length]!;
  return Math.hypot(next[0]-point[0],next[1]-point[1]);
 });
 const total=lengths.reduce((sum,length)=>sum+length,0);
 if(total<=0)return Array.from({length:count},()=>ring[0]!);
 const output:Point[]=[];
 let segment=0,start=0;
 for(let index=0;index<count;index++){
  const target=total*index/count;
  while(segment<ring.length-1&&start+lengths[segment]!<target){start+=lengths[segment]!;segment++;}
  const length=lengths[segment]!;
  output.push(mix(ring[segment]!,ring[(segment+1)%ring.length]!,length>0?(target-start)/length:0));
 }
 return output;
}

function bounds(list:Point[],margin:number){
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const [x,y] of list){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 return [minX-margin,minY-margin,maxX+margin,maxY+margin];
}

export function makeupGeometry(face:Face,aspect:number):MakeupGeometry{
 const lipsOuter=points(face.lipsOuter,aspect),lipsInner=points(face.lipsInner,aspect);
 const first=centroid(points(face.eyes[0],aspect)),second=centroid(points(face.eyes[1],aspect));
 const origin=mix(first,second,.5);
 // The interocular distance is the unit of every size below.
 const unit=Math.max(1e-4,Math.hypot(second[0]-first[0],second[1]-first[1]));
 const right:Point=[(second[0]-first[0])/unit,(second[1]-first[1])/unit];
 const mouth=centroid(lipsOuter);
 let down:Point=[-right[1],right[0]];
 if(dot(add(mouth,origin,-1),down)<0)down=[-down[0],-down[1]];
 // Face coordinates: `a` across the face and `b` from the eyes towards the chin.
 const local=(point:Point):Point=>{const d=add(point,origin,-1);return [dot(d,right),dot(d,down)];};
 const at=(a:number,b:number):Point=>add(add(origin,right,a),down,b);

 const mouthB=clamp(local(mouth)[1],.7*unit,1.6*unit);
 const outline=points(face.outline,aspect).map(local);
 const halfWidth=(side:number)=>clamp(Math.max(0,...outline.map(point=>point[0]*side)),.6*unit,1.5*unit);
 const lowest=outline.reduce((best,point)=>point[1]>best[1]?point:best,outline[0]!);
 const chinB=clamp(lowest[1],mouthB+.35*unit,mouthB+1.1*unit);
 const chinA=clamp(lowest[0],-.3*unit,.3*unit);

 const bridge=points(face.noseBridge,aspect).map(local).sort((a,b)=>a[1]-b[1]);
 const noseTop=bridge[0]!,noseTip=bridge[bridge.length-1]!;
 const noseBase=points(face.noseBase,aspect).map(local);
 const noseHalf=clamp((Math.max(...noseBase.map(p=>p[0]))-Math.min(...noseBase.map(p=>p[0])))/2,.14*unit,.32*unit);
 const cupid=lipsOuter.map(local).reduce((best,point)=>Math.abs(point[0]-local(mouth)[0])<.12*unit&&point[1]<best[1]?point:best,[local(mouth)[0],mouthB] as Point);

 const strokes:number[]=[],radii:number[]=[],cheeks:number[]=[],extent:Point[]=[];
 const stroke=(from:Point,to:Point,radius:number)=>{
  const a=at(from[0],from[1]),b=at(to[0],to[1]);
  strokes.push(...a,...b);radii.push(radius*unit);
  for(const point of [a,b])extent.push([point[0]-radius*unit*2,point[1]-radius*unit*2],[point[0]+radius*unit*2,point[1]+radius*unit*2]);
 };
 const sides=[-1,1];
 // Contour: under each cheekbone, down each side of the nose, and along the jaw.
 for(const side of sides){
  const half=halfWidth(side);
  stroke([side*.9*half,.62*mouthB],[side*.64*half,.9*mouthB],.15);
 }
 for(const side of sides)stroke([mix(noseTop,noseTip,.15)[0]+side*.6*noseHalf,mix(noseTop,noseTip,.15)[1]],[noseTip[0]+side*.95*noseHalf,mix(noseTop,noseTip,.85)[1]],.06);
 for(const side of sides){
  const half=halfWidth(side);
  const corner=outline.reduce((best,point)=>point[0]*side/half+point[1]/chinB>best[0]*side/half+best[1]/chinB?point:best,[side*.8*half,mouthB] as Point);
  stroke(mix(corner,[0,mouthB*.6],.08),mix(corner,[chinA,chinB],.55),.11);
 }
 // Highlighter: nose bridge, top of each cheekbone, forehead, chin, and cupid's bow.
 stroke(mix(noseTop,noseTip,.1),mix(noseTop,noseTip,.8),.05);
 for(const side of sides){
  const half=halfWidth(side);
  stroke([side*.5*half,.36*mouthB],[side*.82*half,.27*mouthB],.1);
 }
 stroke([0,-.7*unit],[0,-.7*unit],.22);
 stroke([chinA,chinB-.28*unit],[chinA,chinB-.28*unit],.11);
 stroke([cupid[0],cupid[1]-.07*unit],[cupid[0],cupid[1]-.07*unit],.045);

 for(const side of sides){
  const half=halfWidth(side);
  const center=at(side*.66*half,.62*mouthB);
  const radiusA=.33*half,radiusB=.24*mouthB;
  cheeks.push(...center,radiusA,radiusB);
  const reach=Math.max(radiusA,radiusB)*1.7;
  extent.push([center[0]-reach,center[1]-reach],[center[0]+reach,center[1]+reach]);
 }
 const feather=.03*unit;
 const eyeRings:number[]=[],browRings:number[]=[],eyeBoxes:number[]=[],browBoxes:number[]=[],lids:number[]=[],eyeFrames:number[]=[],wings:number[]=[];
 const brows=face.brows.map(brow=>points(brow,aspect));
 const lineWidth=.028*unit;
 for(const contour of face.eyes){
  const ring=points(contour,aspect),eye=ring.map(local),center=local(centroid(ring));
  // Each eye takes the brow nearer to it, because detectors do not order the two pairs alike.
  const brow=brows.reduce((best,item)=>Math.abs(local(centroid(item))[0]-center[0])<Math.abs(local(centroid(best))[0]-center[0])?item:best);
  const side=center[0]<0?-1:1;
  const halfA=(Math.max(...eye.map(p=>p[0]))-Math.min(...eye.map(p=>p[0])))/2;
  const halfB=clamp((Math.max(...eye.map(p=>p[1]))-Math.min(...eye.map(p=>p[1])))/2,.04*unit,.25*unit);
  const gap=clamp(center[1]-halfB-Math.max(...brow.map(p=>local(p)[1])),.08*unit,.4*unit);
  const lid=at(center[0]+side*.12*halfA,center[1]-halfB-.3*gap);
  const radiusA=1.2*halfA,radiusB=.8*halfB+.45*gap;
  const corner=eye.reduce((best,point)=>point[0]*side>best[0]*side?point:best);
  const wing=[at(corner[0],corner[1]),at(corner[0]+side*.5*halfA,corner[1]-.55*halfB)];
  const reach=Math.max(radiusA,radiusB)*1.6;
  eyeRings.push(...resampleRing(ring,eyePoints).flat());
  browRings.push(...resampleRing(brow,browPoints).flat());
  eyeBoxes.push(...bounds([[lid[0]-reach,lid[1]-reach],[lid[0]+reach,lid[1]+reach],...ring,...wing],lineWidth*2));
  browBoxes.push(...bounds(brow,feather*2));
  lids.push(...lid,radiusA,radiusB);
  eyeFrames.push(...at(center[0],center[1]),halfB,lineWidth);
  wings.push(...wing[0]!,...wing[1]!);
  extent.push(...brow,[lid[0]-reach,lid[1]-reach],[lid[0]+reach,lid[1]+reach]);
 }
 return {
  box:bounds([...extent,...lipsOuter],feather*2),
  lipsOuter:resampleRing(lipsOuter,outerLipPoints).flat(),
  lipsInner:resampleRing(lipsInner,innerLipPoints).flat(),
  lipsBox:bounds(lipsOuter,feather*2),
  cheeks,axis:right,down,strokes,radii,feather,
  eyeRings,browRings,eyeBoxes,browBoxes,lids,eyeFrames,wings,
 };
}
