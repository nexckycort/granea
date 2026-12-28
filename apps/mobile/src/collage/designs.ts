import {onPage,arrange,dimensions,grids,type Board,type Grid,type Print,type Ratio} from './composition';
import type {Picture} from './layout';

export function gridBoard(count:number,ratio:Ratio,design=0):Board{
 const items=Array.from({length:Math.max(count,1)},()=>({x:0,y:0,width:1,height:1,angle:0,frame:0}));
 return {...arrange({items,ratio,design,gap:0,margin:0,pages:1}),design:0,layouts:[{design,gap:0,margin:0}]};
}
export function fill(board:Board,photos:Picture[]):Board{
 let i=0;
 const items=board.items.map(item=>item.text?item:{...item,photo:photos[i++]});
 return {...board,items,spare:photos.slice(i)};
}
export function home(board:Board,p:Print){
 return Math.max(0,Math.min(board.pages-1,Math.floor((p.x+p.width/2)/dimensions[board.ratio][0])));
}
export const localItems=(board:Board,page:number)=>board.items.filter(p=>!p.text&&home(board,p)===page);
export function space(board:Board,page:number,grid:Grid):Board{
 const items=localItems(board,page);
 if(!items.length)return board;
 const design=grids(items.length)[grid.design]?grid.design:0;
 const placed=arrange({...board,...grid,design,items}).items;
 const layouts=Array.from({length:board.pages},(_,i)=>i===page?{...grid,design}:board.layouts?.[i]??null);
 let j=0;
 return {...board,layouts,items:board.items.map(p=>{
  if(p.text||home(board,p)!==page)return p;
  const item=placed[j++];
  return {...item,x:item.x+page*dimensions[board.ratio][0]};
 })};
}
export function resize(board:Board,ratio:Ratio){
 const [w,h]=dimensions[board.ratio],[a,b]=dimensions[ratio];
 let next:Board={...board,ratio,items:board.items.map(p=>({...p,x:p.x*a/w,y:p.y*b/h,width:p.width*a/w,height:p.height*b/h}))};
 board.layouts?.forEach((grid,i)=>{if(grid)next=space(next,i,grid);});
 return next;
}
export function redesign(board:Board,page:number,target:Board){
 if(board.pages+target.pages-1>1000)return board;
 const base=resize(board,target.ratio),w=dimensions[target.ratio][0];
 const photos=localItems(base,page).flatMap(p=>p.photo?[p.photo]:[]).concat(base.spare??[]);
 const filled=fill(target,photos);
 const shift=target.pages-1;
 const layouts=Array.from({length:base.pages},(_,i)=>base.layouts?.[i]??null);
 layouts.splice(page,1,...Array.from({length:target.pages},(_,i)=>target.layouts?.[i]??null));
 const overrides=Array.from({length:base.pages},(_,i)=>base.overrides?.[i]);
 overrides.splice(page,1,...Array.from({length:target.pages},()=>overrides[page]??target.background));
 return {...base,layouts,overrides,design:target.design,pages:base.pages+shift,spare:filled.spare,
  items:[...base.items.filter(p=>(p.text&&!p.serif)||home(base,p)!==page).map(p=>home(base,p)>page?{...p,x:p.x+w*shift}:p),...filled.items.map(p=>({...p,x:p.x+w*page}))]};
}

export function addPhotos(board:Board,page:number,photos:Picture[],target?:number){
 const items=[...board.items],spare=[...board.spare??[]],grid=board.layouts?.[page];
 const [w,h]=dimensions[board.ratio];
 let selected=target;
 const months=items.some(p=>p.month!==undefined&&home(board,p)===page);
 const labeled=new Set(items.filter(p=>p.serif).map(p=>home(board,p)));
 const calendar=labeled.has(page);
 // A panorama may have its centre on the next page. Fill the visible opening first,
 // then follow the template order instead of stacking the rest over the first page.
 const available=items.flatMap((item,i)=>!item.text&&!item.photo&&item.month===undefined&&!labeled.has(home(board,item))?[i]:[]);
 const openings=available.filter(i=>onPage(items[i],board.ratio,page));
 const batch=photos.length>1&&board.pages>1&&!months&&!calendar&&available.length>0;
 if(batch){
  const visible=new Set(openings);
  for(const i of available)if(!visible.has(i))openings.push(i);
 }
 let cursor=0;
 if(target!==undefined){
  const old=items[target].photo;
  if(old)spare.push(old);
  items[target]={...items[target],photo:photos[0]};
 }else for(const photo of photos){
  const empty=calendar?items.findIndex(p=>!p.text&&!p.photo&&home(board,p)>=page&&board.layouts?.[home(board,p)]&&labeled.has(home(board,p))):months?items.reduce((best,p,i)=>p.month!==undefined&&!p.photo&&p.month<(items[best]?.month??12)?i:best,-1)
   :(openings[cursor++]??-1);
  if(empty>=0){items[empty]={...items[empty],photo};selected=empty;}
  else if(months||calendar||batch)spare.push(photo);
  else{
   const delta=(items.length%5)*38;
   items.push({x:page*w+155+delta,y:h*.22+delta,width:600,height:680,angle:0,frame:grid?0:1,photo});
   selected=items.length-1;
  }
 }
 const next={...board,items,spare};
 return {next:grid&&!calendar?space(next,page,grid):next,selected:target===undefined&&(calendar||batch||months)?undefined:selected};
}

export function placeSpare(board:Board,page:number,i:number,index?:number){
 const spare=[...board.spare??[]],photo=spare.splice(i,1)[0];
 const target=index??board.items.findIndex(p=>!p.text&&!p.photo&&home(board,p)===page);
 if(target<0||board.items[target].text||!photo)return;
 const old=board.items[target].photo;if(old)spare.push(old);
 return {...board,spare,items:board.items.map((p,j)=>j===target?{...p,photo}:p)};
}
