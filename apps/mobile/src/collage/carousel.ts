import {cropSize} from '../editor/model';
import {dimensions,grids,windowBox,type Board,type Grid,type Print,type Ratio} from './composition';
import type {Picture} from './layout';
import type {Scale} from './resolution';

function size(photo:Picture){
 const {source,sourceWidth:w,sourceHeight:h}=photo;
 if(source)return cropSize(source.width,source.height,source.edit);
 return w&&h?{w,h}:undefined;
}

// Try consecutive groups only. A modest page cost favours a spread over many
// single images when both options preserve about the same amount of each photo.
const choices=[1,2,3,4].flatMap(count=>grids(count).map((boxes,design)=>({boxes,design})));
export function automaticCarousel(photos:Picture[],ratio:Ratio):Board{
 const [w,h]=dimensions[ratio];
 const aspects=photos.map(photo=>{
  const bounds=size(photo);
  return bounds?bounds.w/bounds.h:w/h;
 });
 const plan:typeof choices=[];
 const costs:number[]=[];
 costs[photos.length]=0;
 for(let i=photos.length-1;i>=0;i--){
  costs[i]=Infinity;
  for(const choice of choices){
   const {boxes}=choice;
   if(i+boxes.length>photos.length)continue;
   let cost=costs[i+boxes.length]+.42;
   for(const [j,box] of boxes.entries()){
    const factor=box.width*w/(box.height*h*aspects[i+j]);
    cost+=1-Math.min(factor,1/factor);
   }
   if(cost<costs[i]){costs[i]=cost;plan[i]=choice;}
  }
 }
 const items:Print[]=[],layouts:Grid[]=[];
 for(let i=0;i<photos.length&&layouts.length<1000;){
  const {boxes,design}=plan[i];
  for(const box of boxes)items.push({photo:photos[i++],frame:0,angle:0,
   x:(layouts.length+box.x)*w,y:box.y*h,width:box.width*w,height:box.height*h});
  layouts.push({design,gap:0,margin:0});
 }
 return {items,ratio,design:0,gap:0,margin:0,pages:Math.max(1,layouts.length),
  layouts:layouts.length?layouts:[null],spare:photos.slice(items.length)};
}

export function exportReview(board:Board,scale:Scale){
 let empty=0,enlarged=0;
 const [width]=dimensions[board.ratio];
 let first:number|undefined;
 for(const item of board.items){
  if(item.text)continue;
  if(!item.photo){
   empty++;
   const page=Math.floor((item.x+item.width/2)/width);
   first=Math.min(first??board.pages-1,Math.max(0,page));
   continue;
  }
  const bounds=size(item.photo);
  if(!bounds)continue;
  const box=windowBox(item);
  if(Math.max(box.width/bounds.w,box.height/bounds.h)*item.photo.zoom*scale>1.001)enlarged++;
 }
 return {first,empty,enlarged,spare:board.spare?.length??0};
}

// A reusable design carries the geometry and type, but no private photo files.
export function reuseDesign(board:Board,selection:Picture[]):Board{
 let index=0;
 const items=board.items.map(item=>item.text?{...item,photo:undefined}:{
  ...item,locked:false,photo:selection[index++],
 });
 return {...board,items,spare:selection.slice(index),
  background:board.background&&{color:board.background.color},
  overrides:board.overrides?.map(bg=>bg&&{color:bg.color})};
}
