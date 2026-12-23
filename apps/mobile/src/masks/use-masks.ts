import {useCallback,useEffect,useReducer,useState} from 'react';
import {uid,type Edit,type Photo} from '../editor/model';
import {useLatest} from '../lib/use-latest';
import {detectArea} from './detect';
import {createDetector,idle,type Detection} from './detection';
import {discardArea} from './mask-files';
import {addMask,editMasks,foundArea,isShape,newArea,newMask,patchMask,rasterOf,type FoundKind,type LocalMask,type MaskArea,type ShapeKind} from './mask-model';
import {maskSession,startSession} from './mask-session';

const noMasks:LocalMask[]=[];

/** State of the masks panel. `active` is false while another panel is open, which ends whatever was running. */
export function useMasks({photo,edit,update,active}:{photo:Photo;edit:Edit;update:(change:(edit:Edit)=>Edit)=>void;active:boolean}){
 const [session,dispatch]=useReducer(maskSession,startSession);
 const [detection,setDetection]=useState<Detection>(idle);
 const latest=useLatest({photo,edit});
 const change=useCallback((action:(masks:LocalMask[])=>LocalMask[])=>update(value=>editMasks(value,action)),[update]);
 const create=useCallback((area:MaskArea)=>{
  const id=uid();
  change(masks=>addMask(masks,newMask(id,area)));
  dispatch({type:'created',id,area});
 },[change]);
 const [detector]=useState(()=>createDetector({
  run:(target,signal)=>detectArea(latest.current.photo,latest.current.edit,target,signal),
  discard:discardArea,change:setDetection,
  found:(target,raster)=>create(foundArea(target,raster)),
 }));
 useEffect(()=>()=>detector.dispose(),[detector]);
 useEffect(()=>{
  if(!active)return;
  return()=>{detector.cancel();dispatch({type:'close'});};
 },[active,detector]);

 const masks=edit.masks??noMasks;
 const selected=masks.find(mask=>mask.id===session.selected)??masks.at(-1);
 const brush=selected&&!isShape(selected.area)&&!session.adding?session.brush:'off';
 return {
  masks,selected,session:{...session,brush},detection,dispatch,change,
  patch:(patch:Partial<Omit<LocalMask,'id'>>)=>{if(selected)change(list=>patchMask(list,selected.id,patch));},
  add(kind:ShapeKind|'Pintada'){detector.cancel();create(newArea(kind));},
  find(target:FoundKind){
   // The subject and its background are two sides of one area, so the second one is free.
   const sibling=target==='Cielo'?undefined:masks.map(mask=>mask.area).find(area=>area.kind==='Sujeto'||area.kind==='Fondo');
   const raster=sibling&&rasterOf(sibling);
   if(raster)create(foundArea(target,raster));
   else void detector.start(target);
  },
  cancel:detector.cancel,
  /** The preview tints this mask. */
  overlay:active&&session.overlay&&selected?.enabled?selected.id:undefined,
  /** Whether touches on the photo belong to the selected mask. */
  touching:active&&!!selected&&(isShape(selected.area)||brush!=='off'),
 };
}
export type Masks=ReturnType<typeof useMasks>;
