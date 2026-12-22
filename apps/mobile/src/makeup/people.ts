import {readFaces,type Face} from './face';

/** The native Android detector uses the same limit. */
export const maxPeople=10;

/** Every complete face from left to right. In a crowd, the largest faces are kept. */
export function pickPeople(result:unknown):Face[]{
 return readFaces(result).sort((a,b)=>b.area-a.area).slice(0,maxPeople).map(item=>item.face)
  .sort((a,b)=>faceBox(a).x-faceBox(b).x);
}

/** Centre and size of a face, normalized to the photo. Brows count because some outlines are only the jaw. */
export function faceBox(face:Face){
 const points=[...face.outline,...face.brows[0],...face.brows[1]];
 const xs=points.filter((_,index)=>index%2===0),ys=points.filter((_,index)=>index%2===1);
 const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
 return {x:left+width/2,y:top+height/2,width,height};
}

/**
 * Finds which person the stored face belongs to. Positions are compared because the stored landmarks
 * can come from an earlier scan and differ slightly. Returns -1 when that person was not found again.
 */
export function personIndex(people:Face[],face:Face):number{
 const target=faceBox(face);
 let best=-1,nearest=.5;
 people.forEach((person,index)=>{
  const box=faceBox(person);
  const width=Math.max(target.width,box.width),height=Math.max(target.height,box.height);
  if(!width||!height)return;
  const distance=Math.hypot((box.x-target.x)/width,(box.y-target.y)/height);
  if(distance<nearest){best=index;nearest=distance;}
 });
 return best;
}

/** Where to draw a photo so the face fills a square of `size`, with some room for the hair. */
export function portraitFrame(face:Face,photoWidth:number,photoHeight:number,size:number){
 const box=faceBox(face);
 const side=Math.max(box.width*photoWidth,box.height*photoHeight,1)*1.35;
 const scale=size/side;
 return {x:size/2-box.x*photoWidth*scale,y:size/2-box.y*photoHeight*scale,width:photoWidth*scale,height:photoHeight*scale};
}
