import {finite,isObject} from '../lib/validate';

/** Flat `x0,y0,x1,y1…` pairs, normalized to the photo so preview, tiles, and export agree. */
export type Contour=number[];
/**
 * Landmarks of one face. Closed regions are rings; the outline may be a full oval or only the jaw,
 * and the two eyes and brows come in no particular order, because the platform detectors disagree.
 */
export type Face={
 outline:Contour;lipsOuter:Contour;lipsInner:Contour;
 eyes:[Contour,Contour];brows:[Contour,Contour];
 noseBridge:Contour;noseBase:Contour;
 /** Vision pupil centres in eye order, when available. */
 pupils?:[Contour,Contour];
 /**
  * Per eye, in the order of `eyes`: the centre of the iris followed by points on its rim. Only some
  * detectors report irises, and faces stored before they were added have none.
  */
 irises?:[Contour,Contour];
};

/** Someone other than the main face who was retouched. The id links the landmarks to `Edit.people`. */
export type PersonFace=Face&{id:string};
/** The main face of a photo, which wears `Edit.makeup` and `Edit.eyes`, and the other retouched people. */
export type PhotoFace=Face&{others?:PersonFace[]};
/** The detector reports ten people, and the main face may come from a different scan than all of them. */
export const maxOtherFaces=10;

const maxPoints=80;
// Landmarks of a face cut by the frame can fall slightly outside the photo.
const lowest=-.5,highest=1.5;

function contour(value:unknown,minPoints:number):Contour|undefined{
 if(!Array.isArray(value)||value.length%2!==0||value.length<minPoints*2||value.length>maxPoints*2)return;
 const output:number[]=[];
 for(const item of value as unknown[]){
  if(!finite(item)||item<lowest||item>highest)return;
  output.push(Math.round(item*1e4)/1e4);
 }
 return output;
}

function pair(value:unknown,minPoints:number):[Contour,Contour]|undefined{
 if(!Array.isArray(value)||value.length!==2)return;
 const first=contour(value[0],minPoints),second=contour(value[1],minPoints);
 return first&&second?[first,second]:undefined;
}

/** Validates stored or detected landmarks. Anything incomplete is rejected so the photo is scanned again. */
export function decodeFace(value:unknown):Face|undefined{
 if(!isObject(value))return;
 const outline=contour(value.outline,5),lipsOuter=contour(value.lipsOuter,6),lipsInner=contour(value.lipsInner,4);
 const eyes=pair(value.eyes,4),brows=pair(value.brows,3);
 const noseBridge=contour(value.noseBridge,2),noseBase=contour(value.noseBase,2);
 if(!outline||!lipsOuter||!lipsInner||!eyes||!brows||!noseBridge||!noseBase)return;
 // Irises are optional: a missing or damaged pair is dropped and the rest of the face is kept.
 const pupils=pair(value.pupils,1);
 const irises=pair(value.irises,5);
 return {outline,lipsOuter,lipsInner,eyes,brows,noseBridge,noseBase,...(pupils?.every(point=>point.length===2)?{pupils}:{}),...(irises?{irises}:{})};
}

/** `undefined` means the photo was never scanned, `null` that the scan found no face. */
export function decodeStoredFace(value:unknown):PhotoFace|null|undefined{
 if(value===null)return null;
 const face=decodeFace(value);
 if(!face||!isObject(value)||!Array.isArray(value.others))return face;
 const others=new Map<string,PersonFace>();
 for(const item of value.others as unknown[]){
  if(others.size>=maxOtherFaces)break;
  if(!isObject(item)||typeof item.id!=='string'||!item.id||item.id.length>40||others.has(item.id))continue;
  const other=decodeFace(item);
  if(other)others.set(item.id,{id:item.id,...other});
 }
 return others.size?{...face,others:[...others.values()]}:face;
}

const distance=(a:number[],ai:number,b:number[],bi:number)=>Math.hypot(a[ai]!-b[bi]!,a[ai+1]!-b[bi+1]!);
function reversed(line:number[]){
 const output:number[]=[];
 for(let index=line.length-2;index>=0;index-=2)output.push(line[index]!,line[index+1]!);
 return output;
}

/**
 * Joins the polylines a detector reports for one region into a single ring. Detectors do not agree on
 * the direction of each polyline, so every piece is attached by whichever end is nearer.
 */
export function joinRing(parts:unknown):number[]|undefined{
 if(!Array.isArray(parts)||!parts.length||parts.length>4)return;
 const lines:number[][]=[];
 for(const part of parts as unknown[]){
  if(!Array.isArray(part)||part.length<2||part.length%2!==0||!part.every(finite))return;
  lines.push(part as number[]);
 }
 let ring=lines[0]!;
 for(const next of lines.slice(1)){
  const end=ring.length-2;
  ring=[...ring,...(distance(ring,end,next,0)<=distance(ring,end,next,next.length-2)?next:reversed(next))];
 }
 return ring;
}

/** Converts the faces reported by the native detector, dropping those that miss a region. */
export function readFaces(result:unknown):{face:Face;area:number}[]{
 const faces=isObject(result)&&Array.isArray(result.faces)?result.faces as unknown[]:[];
 return faces.flatMap(item=>{
  if(!isObject(item))return [];
  const bounds=Array.isArray(item.bounds)?item.bounds as unknown[]:[];
  const width=bounds[2],height=bounds[3];
  const area=finite(width)&&finite(height)?width*height:0;
  const eyes=Array.isArray(item.eyes)?item.eyes.map(joinRing):undefined;
  const brows=Array.isArray(item.brows)?item.brows.map(joinRing):undefined;
  const irises=Array.isArray(item.irises)?item.irises.map(joinRing):undefined;
  const face=decodeFace({
   outline:joinRing(item.outline),lipsOuter:joinRing(item.lipsOuter),lipsInner:joinRing(item.lipsInner),
   eyes,brows,irises,pupils:item.pupils,noseBridge:joinRing(item.noseBridge),noseBase:joinRing(item.noseBase),
  });
  return face?[{face,area}]:[];
 });
}

/** Keeps the largest complete face, or returns `null` when no usable face was found. */
export function pickFace(result:unknown):Face|null{
 let best:{face:Face;area:number}|undefined;
 for(const item of readFaces(result))if(!best||item.area>best.area)best=item;
 return best?.face??null;
}
