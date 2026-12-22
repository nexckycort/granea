import type {Box,Picture} from './layout';

export const ratios=['4:5','3:4','9:16','1:1','21:9'] as const;
export type Ratio=typeof ratios[number];
export const dimensions:Record<Ratio,[number,number]>={'4:5':[1080,1350],'3:4':[1080,1440],'9:16':[1080,1920],'1:1':[1080,1080],'21:9':[2520,1080]};
export const templates=['Protagonista','Dos instantáneas','Cuatro instantáneas','Álbum','Editorial','Tira fotográfica'];
export const styles=['Sin marco','Clásico','Cuadrado','Vertical','Wide','Mini','Crema','Papel','Desgastado','Irregular','Película negra','Negativo','Circular'];
export type Print=Box&{locked?:boolean;angle:number;frame:number;photo?:Picture};
export type Background={color:string;photo?:Picture};
export type Board={background?:Background;overrides?:(Background|undefined)[];ratio:Ratio;pages:number;items:Print[];design:number;gap:number;margin:number};
export function template(design:number,ratio:Ratio,page=0):Print[]{
 const [w,h]=dimensions[ratio];
 const patterns=[
 [[.13,.12,.74,.76,0]],
 [[.07,.09,.58,.57,-7],[.37,.38,.56,.55,8]],
 [[.06,.05,.43,.44,0],[.51,.05,.43,.44,0],[.06,.51,.43,.44,0],[.51,.51,.43,.44,0]],
 [[.09,.08,.55,.46,-8],[.44,.27,.49,.45,9],[.12,.51,.54,.42,-4]],
 [[.06,.08,.54,.65,0],[.63,.08,.31,.31,0],[.63,.42,.31,.48,0]],
 Array.from({length:4},(_,i)=>[.29,.04+i*.23,.42,.22,0]),
 ];
 return patterns[design].map(([x,y,a,b,angle])=>({x:x*w+page*w,y:y*h,width:a*w,height:b*h,angle,frame:design===4?0:design===5?10:1}));
}
export function grids(n:number){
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
 const [w]=dimensions[board.ratio];
 const order=Array.from({length:board.pages},(_,i)=>i);
 if(action==='remove'&&order.length>1)order.splice(page,1);
 if(action==='copy'||action==='add')order.splice(page+1,0,action==='copy'?page:-1);
 const target=page+(action==='left'?-1:1);
 if((action==='left'||action==='right')&&order[target]!==undefined)[order[page],order[target]]=[target,page];
 const items=board.items.flatMap(item=>{
  const home=Math.min(board.pages-1,Math.max(0,Math.floor((item.x+item.width/2)/w)));
  return order.flatMap((p,i)=>p===home?[{...item,x:item.x+(i-home)*w}]:[]);
 });
 if(action==='add')items.push(...template(board.design,board.ratio,page+1));
 return {...board,items,pages:order.length,overrides:board.overrides&&order.map(i=>board.overrides?.[i])};
}
export function windowBox({width:w,height:h,frame:f}:Print){
 const m=Math.min(w,h)*[0,.055,.065,.03,.05,.07,.06,.065,.075,.07,.065,.12,.09][f];
 const width=w-2*m,height=h-m*([1,5,6,7,8].includes(f)?4:2);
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
