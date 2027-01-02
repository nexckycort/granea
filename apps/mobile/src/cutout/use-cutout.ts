import {useEffect,useMemo,useState} from 'react';
import type {SkImage} from '@shopify/react-native-skia';
import type {Photo} from '../editor/model';
import {brushImage,loadPreview,maskImage,openWorkspace,runSegmentation,type Backdrop,type Workspace} from './cutout-engine';
import type {Base,Marks} from './cutout-model';
import type {Segmentation} from './segment';
import {reportError} from '../lib/report-error';

type Found=Omit<Segmentation,'mask'>&{person:boolean;image:SkImage;points:Marks['points']};

/** Loads the edited photo once and keeps the mask of each base up to date with its control points. */
export function useCutout(photo:Photo,base:Base,marks:Marks,onError:(error:unknown)=>void){
 const [workspace,setWorkspace]=useState<Workspace|null>(null);
 const [found,setFound]=useState<Partial<Record<Base,Found>>>({});
 // The photo and the error handler belong to this opening of the tool, so later renders do not reload it.
 const [initial]=useState({photo,onError});
 useEffect(()=>{
  const controller=new AbortController();
  let opened:Workspace|undefined;
  openWorkspace(initial.photo,controller.signal).then(result=>{
   if(controller.signal.aborted){result.close();return;}
   opened=result;
   setWorkspace(result);
  },(error:unknown)=>{if(controller.signal.aborted)return;reportError('cutout',error);initial.onError(error);});
  return()=>{controller.abort();opened?.close();};
 },[initial]);
 const {points,strokes}=marks;
 const current=found[base];
 const ready=current?.points===points;
 useEffect(()=>{
  if(!workspace||ready)return;
  const controller=new AbortController();
  runSegmentation(workspace,base,points,initial.photo.face,controller.signal).then(result=>{
   if(!result||controller.signal.aborted)return;
   const {mask,...rest}=result;
   const image=maskImage(mask,workspace.raster);
   setFound(old=>({...old,[base]:{...rest,image,points}}));
  }).catch((error:unknown)=>{if(controller.signal.aborted)return;reportError('cutout',error);initial.onError(error);});
  return()=>controller.abort();
 },[workspace,ready,base,points,initial]);
 const brush=useMemo(()=>workspace?brushImage(strokes,{width:workspace.photo.width(),height:workspace.photo.height()}):null,[workspace,strokes]);
 return {workspace,found:current,ready,brush,person:found.subject?.person};
}

/** Decodes the photo chosen as the new background, at preview size and with its own edits. */
export function useBackdrop(backdrop:Backdrop,onError:(error:unknown)=>void){
 const [loaded,setLoaded]=useState<{photo:Photo;image:SkImage}|null>(null);
 const [report]=useState(()=>onError);
 const photo=backdrop.kind==='photo'?backdrop.photo:null;
 useEffect(()=>{
  if(!photo)return;
  const controller=new AbortController();
  loadPreview(photo,controller.signal).then(image=>{
   if(!controller.signal.aborted)setLoaded({photo,image});
  },(error:unknown)=>{if(!controller.signal.aborted)report(error);});
  return()=>controller.abort();
 },[photo,report]);
 return photo&&loaded?.photo===photo?loaded.image:null;
}
