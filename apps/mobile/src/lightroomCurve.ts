import {toneNodes,type ToneCurves} from './develop';

type Point=[number,number];
type Curve=(x:number)=>number;

/** How far a parametric region at ±100 moves the curve, as a share of the distance to the nearest end. */
const parametricReach=.6;

export const namedCurves:Record<string,number[]>={
 'Linear':[0,0,255,255],
 'Medium Contrast':[0,0,32,22,64,56,128,128,192,196,255,255],
 'Strong Contrast':[0,0,32,16,64,50,128,128,192,202,255,255],
};

/** Fritsch–Carlson monotone cubic through sorted points, flat beyond the end points. */
export function monotoneCurve(input:Point[]):Curve{
 const points=[...input].sort((a,b)=>a[0]-b[0]).filter((point,index,all)=>index===0||point[0]>all[index-1][0]);
 if(points.length<2){const y=points[0]?.[1]??0;return points.length?()=>y:x=>x;}
 const n=points.length;
 const slopes=points.slice(1).map((point,index)=>(point[1]-points[index][1])/(point[0]-points[index][0]));
 const tangents=points.map((_,index)=>index===0?slopes[0]:index===n-1?slopes[n-2]:slopes[index-1]*slopes[index]<=0?0:(slopes[index-1]+slopes[index])/2);
 for(let index=0;index<n-1;index++){
  if(slopes[index]===0){tangents[index]=0;tangents[index+1]=0;continue;}
  const a=tangents[index]/slopes[index],b=tangents[index+1]/slopes[index];
  const length=a*a+b*b;
  if(length>9){const scale=3/Math.sqrt(length);tangents[index]=scale*a*slopes[index];tangents[index+1]=scale*b*slopes[index];}
 }
 return x=>{
  if(x<=points[0][0])return points[0][1];
  if(x>=points[n-1][0])return points[n-1][1];
  let index=0;
  while(x>points[index+1][0])index++;
  const [x0,y0]=points[index],[x1,y1]=points[index+1];
  const h=x1-x0,t=(x-x0)/h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*y0+(t3-2*t2+t)*h*tangents[index]+(-2*t3+3*t2)*y1+(t3-t2)*h*tangents[index+1];
 };
}

export function pointCurve(values:readonly number[]|undefined):Curve|undefined{
 if(!values||values.length<4||values.length%2)return undefined;
 const points:Point[]=[];
 for(let index=0;index<values.length;index+=2)points.push([values[index]/255,values[index+1]/255]);
 return monotoneCurve(points);
}

export type Parametric={shadows:number;darks:number;lights:number;highlights:number;splits:[number,number,number]};

export function parametricCurve({shadows,darks,lights,highlights,splits}:Parametric):Curve|undefined{
 if(!shadows&&!darks&&!lights&&!highlights)return undefined;
 const [s1,s2,s3]=[...splits].sort((a,b)=>a-b).map(split=>Math.min(.95,Math.max(.05,split/100)));
 const xs=[0,s1/2,(s1+s2)/2,(s2+s3)/2,(s3+1)/2,1];
 const amounts=[0,shadows,darks,lights,highlights,0];
 return monotoneCurve(xs.map((x,index):Point=>[x,x+amounts[index]/100*parametricReach*Math.min(x,1-x,.25)]));
}

const identity:Curve=x=>x;

/** Composes the parametric, master and per-channel curves into 17 samples per channel. */
export function composeToneCurves(parametric:Curve|undefined,master:Curve|undefined,channels:{r?:Curve;g?:Curve;b?:Curve}):ToneCurves|undefined{
 const base=(x:number)=>(master??identity)((parametric??identity)(x));
 const sample=(channel:Curve|undefined)=>Array.from({length:toneNodes},(_,index)=>
  Math.round(Math.min(1,Math.max(0,(channel??identity)(Math.min(1,Math.max(0,base(index/(toneNodes-1)))))))*1e4)/1e4);
 const tone={r:sample(channels.r),g:sample(channels.g),b:sample(channels.b)};
 const changed=[tone.r,tone.g,tone.b].some(curve=>curve.some((value,index)=>Math.abs(value-index/(toneNodes-1))>1e-3));
 return changed?tone:undefined;
}
