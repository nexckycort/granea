import type {Box,Picture} from './layout';
import {templateSpecs} from './templates';

export const ratios=['3:4','4:5','9:16','1:1','21:9'] as const;
export type Ratio=typeof ratios[number];
export const dimensions:Record<Ratio,[number,number]>={'4:5':[1080,1350],'3:4':[1080,1440],'9:16':[1080,1920],'1:1':[1080,1080],'21:9':[2520,1080]};
export const templates=templateSpecs.map(({name})=>name);
export const styles=['Sin marco','Clásico','Cuadrado','Vertical','Wide','Mini','Crema','Papel','Desgastado','Irregular','Película negra','Negativo','Circular'];
export type Print=Box&{serif?:boolean;booth?:boolean;text?:string;month?:number;locked?:boolean;angle:number;frame:number;photo?:Picture};
export type Background={color:string;photo?:Picture};
export type Board={spare?:Picture[];layouts?:(Grid|null)[];background?:Background;overrides?:(Background|undefined)[];ratio:Ratio;pages:number;items:Print[];design:number;gap:number;margin:number};
export type Grid={design:number;gap:number;margin:number};
export const annual=templates.indexOf('2026 mes a mes');
export const months='Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
export const recap=templates.indexOf('2026 Recap');
type Cell=typeof templateSpecs[number]['prints'][number];
function place(design:number,ratio:Ratio,cells:readonly Cell[],page:number):Print[]{
 const [w,h]=dimensions[ratio];
 return cells.map(([x,y,width,height,angle=0])=>({x:(x+page)*w,y:y*h,width:width*w,height:height*h,angle,...(design===5?{booth:true}:{}),...(design===recap?{month:Math.round((x-.055)*2)+(y>.5?6:0)}:{}),frame:templateSpecs[design].frame}));
}
/** Prints for one page added to a board. Photos that cross a cut are left out because their other half would cover a page that is already in use. */
export function template(design:number,ratio:Ratio,page=0):Print[]{
 const {prints,pages=1}=templateSpecs[design];
 const local=page%pages;
 const inside=prints.filter(([x,,width])=>x>=local&&x+width<=local+1);
 return inside.length?place(design,ratio,inside,page-local):place(design,ratio,templateSpecs[0].prints,page);
}
/** A new board with every page of a template. Its previews are drawn from this same board. */
export function templateBoard(design:number,ratio:Ratio):Board{
 const {prints,pages=1}=templateSpecs[design];
 if(design===annual){
  const [w,h]=dimensions[ratio];
  const items=place(design,ratio,prints,0);
  for(const [page,text] of ['2026',...months].entries()){
   const width=w*(page?.52:.84),height=h*(page?.105:.38);
   items.push({text,serif:true,x:(page+.5)*w-width/2,y:(h-height)/2,width,height,angle:page?2:0,frame:0});
  }
  return {design,ratio,pages,items,gap:0,margin:0,background:{color:'#f6f1e7'},
   layouts:Array.from({length:pages},(_,i)=>i?{design:1,gap:0,margin:0}:null)};
 }
 return {...(design===recap?{background:{color:"#f6f1e7"}}:{}),design,ratio,pages,items:place(design,ratio,prints,0),gap:0,margin:0};
}
export function grids(n:number){
 if(n<=1)return [[{x:0,y:0,width:1,height:1}]];
 const bands=(count:number,rotate=false,hero=false)=>{
  const result:Box[]=[];
  for(let i=0;i<count;i++){
   const cells=hero?(i===0?1:n-1):Math.floor(n/count)+Number(i<n%count);
   const size=hero?(i===0?.62:.38):1/count;
   for(let j=0;j<cells;j++){
    const x=hero&&i===1?.62:i/count,y=j/cells;
    result.push(rotate?{x:y,y:x,width:1/cells,height:size}:{x,y,width:size,height:1/cells});
   }
  }
  return result;
 };
 if(n===2)return [bands(2),bands(2,true)];
 const k=Math.ceil(Math.sqrt(n));
 const result=[bands(k),bands(k,true),bands(2,false,true),bands(2,true,true),bands(n),bands(n,true)];
 if(n>=5)result.push(bands(k-1),bands(k-1,true));
 return result.filter((g,i)=>result.findIndex(a=>JSON.stringify(a)===JSON.stringify(g))===i);
}
export function arrange(board:Board):Board{
 const [w,h]=dimensions[board.ratio];
 const boxes=grids(board.items.length)[board.design];
 const gap=Math.min(board.gap,...boxes.map(b=>Math.min(b.width*(w-2*board.margin),b.height*(h-2*board.margin))*.8));
 const a=w-2*board.margin+gap,b=h-2*board.margin+gap;
 return {...board,items:boxes.map((r,i)=>({...board.items[i],x:board.margin+r.x*a,y:board.margin+r.y*b,width:r.width*a-gap,height:r.height*b-gap}))};
}
export function changePage(board:Board,page:number,action:'add'|'copy'|'remove'|'left'|'right'){
 if((action==='add'||action==='copy')&&board.pages>=1000)return board;
 const [w]=dimensions[board.ratio];
 if(action==='add'){
  // Keep the actual layout, including manual adjustments. A print spanning a cut
  // must not cover an existing page. Captions and pictures belong to the original.
  const frames=board.items.filter(item=>!item.text&&item.x>=page*w-1e-6&&item.x+item.width<=(page+1)*w+1e-6);
  const items=page===board.pages-1?[...board.items]:board.items.map(item=>
   item.x+item.width/2>=(page+1)*w?{...item,x:item.x+w}:item);
  if(frames.length)for(const item of frames)items.push({...item,x:item.x+w,photo:undefined,locked:false});
  else items.push(...template(0,board.ratio,page+1));
  const layouts=board.layouts?.slice();
  layouts?.splice(page+1,0,board.layouts?.[page]??null);
  const overrides=board.overrides?.slice();
  if(overrides&&page<overrides.length)overrides.splice(page+1,0,overrides[page]);
  return {...board,items,layouts,overrides,pages:board.pages+1};
 }
 const order=Array.from({length:board.pages},(_,i)=>i);
 if(action==='remove'&&order.length>1)order.splice(page,1);
 if(action==='copy')order.splice(page+1,0,page);
 const target=page+(action==='left'?-1:1);
 if((action==='left'||action==='right')&&order[target]!==undefined)[order[page],order[target]]=[target,page];
 const items=board.items.flatMap(item=>{
  const home=Math.min(board.pages-1,Math.max(0,Math.floor((item.x+item.width/2)/w)));
  return order.flatMap((p,i)=>p===home?[{...item,x:item.x+(i-home)*w}]:[]);
 });
 return {...board,items,layouts:board.layouts&&order.map(i=>board.layouts?.[i]??null),pages:order.length,overrides:board.overrides&&order.map(i=>board.overrides?.[i])};
}
export function windowBox({width:w,height:h,frame:f,month}:Print){
 const m=Math.min(w,h)*[0,.055,.065,.03,.05,.07,.06,.065,.075,.07,.065,.12,.09][f];
 const width=w-2*m,height=h-m*([1,5,6,7,8].includes(f)?4:2);
 if(month!==undefined)return {x:m,y:m,width,height:Math.min(height,h*.84-m)};
 const side=Math.min(width,height);
 return f===12?{x:(w-side)/2,y:(h-side)/2,width:side,height:side}:{x:m,y:m,width,height};
}
export function reframe(p:Print,frame:number){
 const ratio=[0,.83,1,.72,1.48,.61,.84,.85,.87,.9,1.25,1.45,1][frame];
 if(!ratio)return {...p,frame};
 const width=Math.sqrt(p.width*p.height*ratio),height=width/ratio;
 return {...p,frame,width,height,x:p.x+(p.width-width)/2,y:p.y+(p.height-height)/2};
}

// Project the rotated print and page onto each rectangle's axes.
export function onPage(item:Print,ratio:Ratio,page:number){
 const [w,h]=dimensions[ratio];
 const a=item.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const x=item.x+item.width/2-(page+.5)*w,y=item.y+item.height/2-h/2;
 const u=Math.abs(c),v=Math.abs(s);
 return Math.abs(x)*2<w+u*item.width+v*item.height&&Math.abs(y)*2<h+v*item.width+u*item.height
  &&Math.abs(c*x+s*y)*2<item.width+u*w+v*h&&Math.abs(c*y-s*x)*2<item.height+u*h+v*w;
}

export function backdrop(board:Board,page:number){
 const [width,height]=dimensions[board.ratio];
 const local=board.overrides?.[page];
 const value=local??board.background;
 const print:Print={x:local?0:-page*width,y:0,width:local?width:width*board.pages,height,frame:0,angle:0,photo:value?.photo};
 return {value,print};
}
export function paintBackground(board:Board,page:number,value:Background,all:boolean):Board{
 if(all)return {...board,background:value,overrides:undefined};
 const overrides=[...board.overrides??[]];
 overrides[page]=value;
 return {...board,overrides};
}

// Keep a print centred on a nearby cut while rotating or resizing it.
export function positionPrint(board:Board,item:Print){
 const [w,h]=dimensions[board.ratio];
 const centre=item.x+item.width/2;
 const cut=Math.round(centre/w)*w;
 const snap=cut>0&&cut<w*board.pages&&Math.abs(centre-cut)<w*.018;
 return {...item,x:Math.max(0,Math.min(w*board.pages,snap?cut:centre))-item.width/2,
  y:Math.max(-item.height/2,Math.min(h-item.height/2,item.y))};
}
