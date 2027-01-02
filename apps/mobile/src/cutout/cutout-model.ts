import {clamp} from '../editor/model';

export const targets=['Sujeto','Cabello','Cielo','Fondo'] as const;
export type Target=typeof targets[number];
/** The background is the complement of the subject, so it has no mask of its own. */
export type Base='subject'|'object'|'hair'|'sky';
/** Positions are normalized to the edited photo. `include` always refers to the base mask. */
export type Point={x:number;y:number;include:boolean};
/** `size` is the brush diameter as a fraction of the long edge; `path` holds flat `x,y` pairs. */
export type Stroke={path:number[];size:number;include:boolean};
export type Marks={points:Point[];strokes:Stroke[]};
/** Each mask has its own undo history, so undoing never changes the one that is not on screen. */
export type Edits=Record<Base,{current:Marks;past:Marks[]}>;

export const maxPoints=24;
export const maxStrokes=160;
const undoSteps=40;
const blank:Marks={points:[],strokes:[]};
export const noEdits:Edits={subject:{current:blank,past:[]},object:{current:blank,past:[]},hair:{current:blank,past:[]},sky:{current:blank,past:[]}};

export const baseOf=(target:Target):Base=>target==='Cielo'?'sky':target==='Cabello'?'hair':'subject';
/** 1 when the visible side is the base mask, -1 when it is everything else. */
export const sideOf=(target:Target,keep:boolean)=>(target==='Fondo')===keep?-1:1;
/** Marks drawn while the background is selected mean the opposite for the subject mask. */
export const includes=(target:Target,add:boolean)=>target==='Fondo'?!add:add;

function change(edits:Edits,base:Base,marks:Marks):Edits{
 const {current,past}=edits[base];
 return {...edits,[base]:{current:marks,past:[...past,current].slice(-undoSteps)}};
}

/** Adds a point, or removes the one already at that place. `reach` is a normalized distance per axis. */
export function togglePoint(edits:Edits,base:Base,point:Point,reach:{x:number;y:number}):Edits{
 const marks=edits[base].current;
 const hit=marks.points.findIndex(item=>Math.hypot((item.x-point.x)/reach.x,(item.y-point.y)/reach.y)<1);
 if(hit>=0)return change(edits,base,{...marks,points:marks.points.filter((_,index)=>index!==hit)});
 if(marks.points.length>=maxPoints)return edits;
 return change(edits,base,{...marks,points:[...marks.points,{...point,x:clamp(point.x,0,1),y:clamp(point.y,0,1)}]});
}

export function addStroke(edits:Edits,base:Base,stroke:Stroke):Edits{
 const marks=edits[base].current;
 if(stroke.path.length<2||marks.strokes.length>=maxStrokes)return edits;
 return change(edits,base,{...marks,strokes:[...marks.strokes,stroke]});
}

export function clearMarks(edits:Edits,base:Base):Edits{
 const {points,strokes}=edits[base].current;
 return points.length||strokes.length?change(edits,base,blank):edits;
}

export function undo(edits:Edits,base:Base):Edits{
 const {past}=edits[base],previous=past.at(-1);
 return previous?{...edits,[base]:{current:previous,past:past.slice(0,-1)}}:edits;
}

export const hasMarks=(edits:Edits)=>Object.values(edits).some(({current})=>current.points.length+current.strokes.length>0);

/** Part of an image that fills a frame of the given shape without stretching. */
export function coverCrop(width:number,height:number,frameWidth:number,frameHeight:number){
 const scale=Math.min(width/frameWidth,height/frameHeight);
 const w=frameWidth*scale,h=frameHeight*scale;
 return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};
}

export function fitEdge(width:number,height:number,edge:number){
 const scale=Math.min(1,edge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
