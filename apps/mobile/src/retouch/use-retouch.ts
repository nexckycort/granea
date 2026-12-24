import {useEffect,useRef,useState} from 'react';
import type {Photo} from '../editor/model';
import {detectFace} from '../makeup/use-face-scans';
import {addHairSelection,addStrokes} from './build';
import {openPhoto,writeCopy} from './files';
import type {HairSelector} from './hair-mask';
import {defaults,emptyHistory,push,redo,retune,undo,type Settings,type Stroke,type Tool} from './model';
import type {Renderer} from './raster';
import {reportError} from '../lib/report-error';

type Work='opening'|'applying'|'selecting'|'saving'|null;
/** One frame for the busy indicator to appear before work that blocks JavaScript. */
const frame=()=>new Promise<void>(resolve=>{requestAnimationFrame(()=>setTimeout(resolve,0));});

export function useRetouch(photo:Photo,onError:(error:unknown)=>void){
 const [renderer,setRenderer]=useState<Renderer>();
 const [history,setHistory]=useState(emptyHistory);
 const [image,setImage]=useState<Renderer['base']>();
 const [work,setWork]=useState<Work>('opening');
 const [failed,setFailed]=useState(false);
 const [settings,setSettings]=useState(defaults);
 const mounted=useRef(true),running=useRef(false);
 // True while the tool of the last operation is still selected, so its sliders keep adjusting it.
 const open=useRef(false);
 const adjusting=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const uri=photo.preview;
 useEffect(()=>{
  mounted.current=true;
  let active=true;
  openPhoto(uri).then(next=>{
   if(!active)return;
   setRenderer(next);setImage(next.base);setWork(null);
  },()=>{if(active){setFailed(true);setWork(null);}});
  return ()=>{active=false;mounted.current=false;clearTimeout(adjusting.current);};
 },[uri]);

 async function run(kind:Work,task:()=>Promise<void>){
  if(running.current)return;
  running.current=true;setWork(kind);
  try{await frame();await task();}
  catch(error){reportError('retouch',error);if(mounted.current)onError(error);}
  finally{running.current=false;if(mounted.current)setWork(null);}
 }
 /** Drops a delayed preview of a slider change. The history already holds its value. */
 function settle(){
  clearTimeout(adjusting.current);
  return history;
 }
 function show(next:typeof history){
  if(!renderer)return;
  setImage(renderer.render(next.current));
  setHistory(next);
 }
 const apply=(strokes:Stroke[],tool:Tool,offset?:{dx:number;dy:number})=>run('applying',async()=>{
  if(!renderer)return;
  const from=settle();
  const operations=await addStrokes({
   operations:from.current,strokes,tool,settings:settings[tool],offset,open:open.current,
   render:renderer.render,cancelled:()=>!mounted.current,
  });
  if(!operations||!mounted.current)return;
  open.current=true;
  show(push(from,operations));
 });
 const selectHair=(select:HairSelector)=>run('selecting',async()=>{
  if(!renderer)return;
  const from=settle(),cancelled=()=>!mounted.current;
  const face=photo.face??await detectFace(photo.preview);
  if(cancelled())return;
  if(!face)throw new Error('No se encontró una cara en esta foto. Pinta el cabello con el pincel.');
  const operations=await addHairSelection({operations:from.current,face,settings:settings.Cabello,open:open.current,select,render:renderer.render,cancelled});
  if(!operations||cancelled())return;
  open.current=true;
  show(push(from,operations));
 });
 function adjust(tool:Tool,change:Partial<Settings>){
  const next={...settings[tool],...change};
  setSettings({...settings,[tool]:next});
  const last=history.current.at(-1);
  if(!last||!open.current||!renderer||running.current)return;
  const tuned=retune(last,tool,next);
  if(tuned===last||change.size!==undefined)return;
  const adjusted={...history,current:[...history.current.slice(0,-1),tuned]};
  setHistory(adjusted);
  clearTimeout(adjusting.current);
  adjusting.current=setTimeout(()=>{
   try{setImage(renderer.render(adjusted.current));}catch(error){reportError('retouch',error);onError(error);}
  },90);
 }
 const step=(change:typeof undo)=>run('applying',async()=>{
  const next=change(settle());
  open.current=false;
  show(next);
 });
 const save=(store:(uri:string)=>Promise<void>,done:()=>void)=>run('saving',async()=>{
  const cancelled=()=>!mounted.current;
  const copy=await writeCopy(photo,settle().current,cancelled);
  if(!copy)return;
  await store(copy);
  if(mounted.current)done();
 });
 return {
  image,base:renderer?.base,work,failed,settings,apply,selectHair,adjust,save,
  undo:()=>step(undo),redo:()=>step(redo),
  canUndo:history.past.length>0,canRedo:history.future.length>0,changed:history.current.length>0,
  hairSelected:history.current.at(-1)?.kind==='hair',
  leaveTool:()=>{open.current=false;},
 };
}
