export const tools=['Corrector','Clonar','Borrar','Suavizar','Ojeras','Dientes','Cabello'] as const;
export type Tool=typeof tools[number];

/** Flat `x0,y0,x1,y1…` pairs normalized to the photo. The radius is a fraction of its shorter side. */
export type Stroke={
 points:number[];radius:number;
 /** Takes away from the selection below it instead of adding to it. */
 erase?:true;
};
export type Box={x:number;y:number;width:number;height:number};
export type Point={x:number;y:number};
export type Lab=[number,number,number];
/** Small RGBA texture laid over `box`, which is normalized to the photo. */
export type Grid={box:Box;cols:number;rows:number};
/** Automatic selection: its strength, one byte per cell. */
export type HairMask=Grid&{alpha:Uint8Array};

/**
 * Every decision is taken once on the bounded preview and stored in normalized units. Preview and
 * export only replay these operations, so the saved copy matches what was approved on screen.
 */
export type Operation=
 |{kind:'clone';strokes:Stroke[];dx:number;dy:number;amount:number}
 |{kind:'patch';strokes:Stroke[];grid:Grid;offsets:Uint8Array;tone:Uint8Array;range:number}
 |{kind:'tone';strokes:Stroke[];grid:Grid;tone:Uint8Array;range:number;amount:number}
 |{kind:'teeth';strokes:Stroke[];reference:Lab;amount:number}
 /** Strokes refine the automatic selection, or stand alone without one. */
 |{kind:'hair';strokes:Stroke[];selection?:HairMask;reference:Lab;amount:number;color:HairColor;reach:number};

export const hairColors={
 Negro:'#1C1817',Castaño:'#5A3823',Chocolate:'#45271F',Cobrizo:'#A64F23',Rojo:'#8E1F22',
 Rubio:'#C79A5B',Platino:'#D8CBB4',Rosa:'#D9688F',Azul:'#2F5FA8',Violeta:'#6B3F94',
};
export type HairColor=keyof typeof hairColors;
export const hairNames=Object.keys(hairColors) as HairColor[];

export type Settings={size:number;amount:number;reach:number;color:HairColor};
/** Brush size is in screen points, so zooming in gives a finer brush. */
export const defaults:Record<Tool,Settings>={
 Corrector:{size:14,amount:100,reach:50,color:'Castaño'},
 Clonar:{size:22,amount:100,reach:50,color:'Castaño'},
 Borrar:{size:18,amount:100,reach:50,color:'Castaño'},
 Suavizar:{size:30,amount:55,reach:50,color:'Castaño'},
 Ojeras:{size:16,amount:55,reach:50,color:'Castaño'},
 Dientes:{size:10,amount:50,reach:50,color:'Castaño'},
 Cabello:{size:34,amount:70,reach:50,color:'Castaño'},
};
export const adjustable=(tool:Tool)=>tool!=='Corrector'&&tool!=='Borrar';

/** Soft masks fade out inside the brush. Patch masks cover it fully and fade just outside. */
export const maskSpread=1.4;
export function strokeBounds(strokes:Stroke[],width:number,height:number,spread=maskSpread):Box{
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const {points,radius} of strokes){
  const pad=radius*Math.min(width,height)*spread+1;
  for(let i=0;i<points.length;i+=2){
   const x=points[i]!*width,y=points[i+1]!*height;
   left=Math.min(left,x-pad);right=Math.max(right,x+pad);
   top=Math.min(top,y-pad);bottom=Math.max(bottom,y+pad);
  }
 }
 return clip({x:left,y:top,width:right-left,height:bottom-top},width,height);
}

/** Pixels an operation can change. */
export function operationBounds(operation:Operation,width:number,height:number):Box{
 const selection=operation.kind==='hair'?operation.selection:undefined;
 const strokes=operation.strokes.length?strokeBounds(operation.strokes,width,height):undefined;
 if(!selection)return strokes??{x:0,y:0,width:0,height:0};
 const box=clip(scaled(selection.box,width,height),width,height);
 if(!strokes)return box;
 const x=Math.min(box.x,strokes.x),y=Math.min(box.y,strokes.y);
 return {x,y,width:Math.max(box.x+box.width,strokes.x+strokes.width)-x,height:Math.max(box.y+box.height,strokes.y+strokes.height)-y};
}

/** Expands to whole pixels and cuts to the image. The size is zero when nothing overlaps. */
export function clip(box:Box,width:number,height:number):Box{
 const x=Math.max(0,Math.floor(box.x)),y=Math.max(0,Math.floor(box.y));
 return {
  x,y,
  width:Math.max(0,Math.min(width,Math.ceil(box.x+box.width))-x),
  height:Math.max(0,Math.min(height,Math.ceil(box.y+box.height))-y),
 };
}
export const grow=(box:Box,by:number):Box=>({x:box.x-by,y:box.y-by,width:box.width+by*2,height:box.height+by*2});
export const normalized=(box:Box,width:number,height:number):Box=>
 ({x:box.x/width,y:box.y/height,width:box.width/width,height:box.height/height});

export function scaled(box:Box,width:number,height:number):Box{
 return {x:box.x*width,y:box.y*height,width:box.width*width,height:box.height*height};
}

/** Color and tone sliders keep adjusting the last operation while its tool stays selected. */
export function retune(operation:Operation,tool:Tool,settings:Settings):Operation{
 const amount=settings.amount/100;
 if(tool==='Cabello'&&operation.kind==='hair')return {...operation,amount,color:settings.color,reach:settings.reach/100};
 if(tool==='Dientes'&&operation.kind==='teeth')return {...operation,amount};
 if((tool==='Suavizar'||tool==='Ojeras')&&operation.kind==='tone')return {...operation,amount};
 if(tool==='Clonar'&&operation.kind==='clone')return {...operation,amount};
 return operation;
}

export type History={past:Operation[][];future:Operation[][];current:Operation[]};
export const emptyHistory:History={past:[],future:[],current:[]};
export const push=(history:History,current:Operation[]):History=>({past:[...history.past,history.current],future:[],current});
export function undo(history:History):History{
 const current=history.past.at(-1);
 return current?{past:history.past.slice(0,-1),future:[history.current,...history.future],current}:history;
}
export function redo(history:History):History{
 const [current,...future]=history.future;
 return current?{past:[...history.past,history.current],future,current}:history;
}
