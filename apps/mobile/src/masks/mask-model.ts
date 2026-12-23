import {clamp,type Edit} from '../editor/model';

/**
 * Every pixel evaluates all masks, and each needs three uniform vectors. Six keep the edit shader well under the
 * 224 vectors that GLES 3 guarantees, and six areas fit in two texture reads (three per texel).
 */
export const maskLimit=6;
export const shapeKinds=['Radial','Degradado','Pincel'] as const;
export const foundKinds=['Sujeto','Cielo','Fondo'] as const;
export type ShapeKind=typeof shapeKinds[number];
export type FoundKind=typeof foundKinds[number];

/** Positions are normalized to the photo, before cropping. `size` is the brush diameter as a share of its long edge. */
export type MaskStroke={path:number[];size:number;add:boolean};
/** `shift` and `soft` are distances in 1/256 of the long edge of the photo. */
type Painted={strokes:MaskStroke[];shift:number;soft:number};
export type MaskArea=
 /** Placed on the cropped frame, where the single mask of older versions lived. */
 | {kind:ShapeKind;x:number;y:number;radius:number}
 /** `raster` is a file that belongs to the photo. The background shares the one of the subject. */
 | {kind:FoundKind;raster:string}&Painted
 | {kind:'Pintada'}&Painted;
export type ShapeArea=Extract<MaskArea,{kind:ShapeKind}>;
export type RasterArea=Exclude<MaskArea,ShapeArea>;

export const toneKeys=['exposure','contrast','highlights','shadows','temperature','saturation'] as const;
export type MaskTone=Record<typeof toneKeys[number],number>;
export type LocalMask=MaskTone&{id:string;name?:string;enabled:boolean;invert:boolean;area:MaskArea};

export const maxStrokes=60;
export const maxPathPoints=96;
export const maxNameLength=40;
export const softRange=[.5,5] as const;
export const shiftRange=[-3,3] as const;
export const defaultSoft=1;

export const isShape=(area:MaskArea):area is ShapeArea=>'radius' in area;
export const rasterOf=(area:MaskArea)=>'raster' in area?area.raster:undefined;

export function newArea(kind:ShapeKind|'Pintada'):MaskArea{
 return kind==='Pintada'?{kind,strokes:[],shift:0,soft:defaultSoft}:{kind,x:.5,y:.5,radius:.35};
}
export const foundArea=(kind:FoundKind,raster:string):MaskArea=>({kind,raster,strokes:[],shift:0,soft:defaultSoft});
export function newMask(id:string,area:MaskArea):LocalMask{
 return {id,enabled:true,invert:false,exposure:0,contrast:0,highlights:0,shadows:0,temperature:0,saturation:0,area};
}

/** The areas that travel as a texture, in the order of its channels. */
export function rasterAreas(masks:readonly LocalMask[]|undefined){
 const areas:RasterArea[]=[];
 for(const {enabled,area} of masks??[])if(enabled&&!isShape(area))areas.push(area);
 return areas;
}

/** Changes the list of an edit. The same edit comes back when nothing changed. */
export function editMasks(edit:Edit,change:(masks:LocalMask[])=>LocalMask[]):Edit{
 const masks=edit.masks??[],next=change(masks);
 return next===masks?edit:{...edit,masks:next.length?next:undefined};
}
export const addMask=(masks:LocalMask[],mask:LocalMask)=>masks.length<maskLimit?[...masks,mask]:masks;
export const removeMask=(masks:LocalMask[],id:string)=>masks.filter(mask=>mask.id!==id);
export function patchMask(masks:LocalMask[],id:string,patch:Partial<Omit<LocalMask,'id'>>){
 return masks.map(mask=>mask.id===id?{...mask,...patch}:mask);
}
export function duplicateMask(masks:LocalMask[],id:string,copy:string){
 const index=masks.findIndex(mask=>mask.id===id);
 if(index<0||masks.length>=maskLimit)return masks;
 return [...masks.slice(0,index+1),{...masks[index],id:copy},...masks.slice(index+1)];
}
/** Masks apply in order, each over the result of the previous one. */
export function moveMask(masks:LocalMask[],id:string,step:-1|1){
 const from=masks.findIndex(mask=>mask.id===id),to=from+step;
 if(from<0||to<0||to>=masks.length)return masks;
 const next=[...masks];
 [next[from],next[to]]=[next[to],next[from]];
 return next;
}

const round=(value:number)=>Math.round(clamp(value,0,1)*1e4)/1e4;
/** Rounds a stroke and halves its points until it fits, always keeping both ends. */
export function compactStroke({path,size,add}:MaskStroke):MaskStroke{
 let points=Array.from({length:Math.floor(path.length/2)},(_,i)=>[round(path[i*2]),round(path[i*2+1])]);
 while(points.length>maxPathPoints)points=points.filter((_,i)=>i%2===0||i===points.length-1);
 return {path:points.flat(),size,add};
}
export function addStroke(masks:LocalMask[],id:string,stroke:MaskStroke){
 const area=masks.find(mask=>mask.id===id)?.area;
 if(!area||isShape(area)||stroke.path.length<2||area.strokes.length>=maxStrokes)return masks;
 return patchMask(masks,id,{area:{...area,strokes:[...area.strokes,compactStroke(stroke)]}});
}

/** One visible name per mask. Repeated names get a number, because the list identifies masks by it. */
export function maskLabels(masks:readonly LocalMask[],t:(key:string)=>string){
 const used=new Set<string>();
 return masks.map(({name,area})=>{
  const base=name??t(area.kind==='Pincel'?'Pincel circular':area.kind);
  let label=base;
  for(let n=2;used.has(label);n++)label=base+' '+n;
  used.add(label);
  return label;
 });
}
