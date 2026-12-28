import type {Photo} from '../editor/model';
import {blank,decodeLibrary,mapEdit,storedLibrary} from '../library/library-codec';
import {depthOf,mapDepth} from '../lens/depth';
import {finite,isObject} from '../lib/validate';
import {grids,ratios,styles,templates,type Background,type Board,type Print} from './composition';
import type {Picture} from './layout';
import {defaultScale,fitScale,scales,type Scale} from './resolution';

export const collageFolder='granea-collages';
/** Copies of the photos, shared between projects. Never part of the library, whose sweep only looks at its own folder. */
export const collageFiles=collageFolder+'/files';
export const collageVersion=1;

export type CollageKind='layout'|'free';
/** `cover` is a small picture of the first page. A write without one marks it as out of date. */
export type CollageProject={kind:CollageKind;name:string;updated:number;scale:Scale;board:Board;cover?:string};

/** Written by a newer build. It is valid data that this build must not replace. */
export class IncompatibleProject extends Error{}
const invalid=()=>new Error('Proyecto no válido.');
const filePattern=/^granea-collages\/files\/[\w-]+(\.[\w-]+)*$/;

/** iOS can move the app container, so files are stored relative to the document directory. */
function storedFile(uri:string){
 const path=uri.slice(uri.indexOf('/'+collageFolder+'/')+1);
 // A file the project does not own could disappear, so it is never saved.
 if(!filePattern.test(path))throw invalid();
 return path;
}

/** Rewrites every file a photo needs, including the second photo of a composition. */
export function mapPhotoFiles(photo:Photo,path:(uri:string)=>string):Photo{
 const edit=(value:Photo['edit'])=>mapEdit(value,path,lut=>lut);
 const depth=depthOf(photo);
 return {...photo,uri:path(photo.uri),preview:path(photo.preview),depth:depth&&mapDepth(depth,path),edit:edit(photo.edit),history:photo.history.map(step=>({...step,edit:edit(step.edit)}))};
}
export function photoFiles(photo:Photo){
 const files=new Set<string>();
 mapPhotoFiles(photo,uri=>{files.add(uri);return uri;});
 return files;
}

const pictures=(board:Board)=>[...board.spare??[],board.background?.photo,...(board.overrides??[]).map(item=>item?.photo),...board.items.map(item=>item.photo)].filter(item=>item!==undefined);
export const pictureFiles=(picture:Picture)=>new Set([picture.uri,picture.preview,...(picture.source?photoFiles(picture.source):[])]);
/** Every file a project needs, so that cleanup keeps it. */
export function projectFiles({board,cover}:CollageProject){
 const files=new Set(cover?[cover]:[]);
 for(const picture of pictures(board))for(const uri of pictureFiles(picture))files.add(uri);
 return files;
}
/** Applies a change to every picture of a board. Returning undefined leaves an empty frame. */
export function mapPictures(board:Board,change:(picture:Picture)=>Picture|undefined):Board{
 const background=<T extends Background|undefined>(value:T)=>value?.photo?{...value,photo:change(value.photo)}:value;
 return {
  ...board,
  ...(board.spare?{spare:board.spare.map(change).filter(p=>p!==undefined)}:{}),
  ...(board.background?{background:background(board.background)}:{}),
  ...(board.overrides?{overrides:Array.from(board.overrides,background)}:{}),
  items:board.items.map(item=>item.photo?{...item,photo:change(item.photo)}:item),
 };
}
export const hasContent=(board:Board)=>board.items.some(item=>item.photo||item.text)||!!board.spare?.length||!!board.background||!!board.overrides?.some(Boolean);

export function encodeProject(project:CollageProject){
 const {kind,name,updated,scale,cover,board}=project;
 // Edited photos go through the library codec, which already validates, migrates and stores each LUT once.
 const sources=new Map<Photo,string>();
 const background=(value:Background|undefined)=>value?{color:value.color,...(value.photo?{photo:picture(value.photo)}:{})}:null;
 function picture({uri,preview,source,sourceWidth,sourceHeight,zoom,horizontal,vertical}:Picture){
  let id=source&&sources.get(source);
  if(source&&!id){id='p'+sources.size;sources.set(source,id);}
  return {uri:storedFile(uri),preview:storedFile(preview),source:id,sourceWidth,sourceHeight,zoom,horizontal,vertical};
 }
 const saved={
  layouts:board.layouts,spare:board.spare?.map(picture),ratio:board.ratio,pages:board.pages,design:board.design,gap:board.gap,margin:board.margin,
  background:background(board.background),overrides:board.overrides&&Array.from(board.overrides,background),
  items:board.items.map(({x,y,width,height,angle,frame,serif,booth,text,month,locked,photo})=>({x,y,width,height,angle,frame,serif,booth,text,month,locked,photo:photo&&picture(photo)})),
 };
 const photos=Array.from(sources,([photo,id])=>({...mapPhotoFiles(photo,storedFile),id,thumb:undefined,albumId:undefined}));
 const library:unknown=photos.length?JSON.parse(JSON.stringify(storedLibrary({...blank,photos}))):undefined;
 return JSON.stringify({version:collageVersion,kind,name,updated,scale,cover:cover&&storedFile(cover),board:saved,library});
}

const range=(value:unknown,min:number,max:number):value is number=>finite(value)&&value>=min&&value<=max;
const count=(value:unknown,min:number,max:number):value is number=>range(value,min,max)&&Number.isInteger(value);
const color=(value:unknown):value is string=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);

/**
 * Rebuilds a project from its file. Anything damaged rejects the whole project instead of dropping a photo,
 * because the next save would make that loss permanent. The caller keeps the file it could not read.
 */
export function decodeProject(raw:string,documentRoot:string):CollageProject{
 const value:unknown=JSON.parse(raw);
 if(!isObject(value))throw invalid();
 if(value.version!==collageVersion)throw new IncompatibleProject('Versión de proyecto incompatible.');
 const root=documentRoot.replace(/\/?$/,'/');
 const file=(path:unknown)=>{
  if(typeof path!=='string'||!filePattern.test(path))throw invalid();
  return root+path;
 };
 const decoded=value.library===undefined?undefined:decodeLibrary(JSON.stringify(value.library),root);
 if(decoded?.dropped)throw invalid();
 const sources=new Map(decoded?.library.photos.map(photo=>[photo.id,mapPhotoFiles(photo,file)]));
 function picture(item:unknown):Picture{
  if(!isObject(item))throw invalid();
  const {zoom,horizontal,vertical,source,sourceWidth,sourceHeight}=item;
  if(!range(zoom,1,3)||!range(horizontal,-1,1)||!range(vertical,-1,1))throw invalid();
  const photo=typeof source==='string'?sources.get(source):undefined;
  if(source!==undefined&&!photo)throw invalid();
  return {
   uri:file(item.uri),preview:file(item.preview),zoom,horizontal,vertical,...(photo?{source:photo}:{}),
   ...(range(sourceWidth,1,1e6)&&range(sourceHeight,1,1e6)?{sourceWidth,sourceHeight}:{}),
  };
 }
 function background(item:unknown):Background|undefined{
  if(item===null||item===undefined)return undefined;
  if(!isObject(item)||!color(item.color))throw invalid();
  return {color:item.color,...(item.photo===undefined?{}:{photo:picture(item.photo)})};
 }
 function print(item:unknown):Print{
  if(!isObject(item))throw invalid();
  const {x,y,width,height,angle,frame}=item;
  if(!range(x,-1e6,1e6)||!range(y,-1e6,1e6)||!range(width,1,1e6)||!range(height,1,1e6)||!range(angle,-360,360)||!count(frame,0,styles.length-1))throw invalid();
  if(item.text!==undefined&&(typeof item.text!=='string'||!item.text.length||item.text.length>100))throw invalid();
  if(item.month!==undefined&&!count(item.month,0,11))throw invalid();
  return {x,y,width,height,angle,frame,...(item.serif===true?{serif:true}:{}),...(item.booth===true?{booth:true}:{}),...(typeof item.text==="string"?{text:item.text}:{}),...(item.month!==undefined?{month:item.month}:{}),...(item.locked===true?{locked:true}:{}),...(item.photo===undefined?{}:{photo:picture(item.photo)})};
 }
 const {board,name,updated,cover}=value;
 const kind=value.kind==='layout'||value.kind==='free'?value.kind:undefined;
 if(!kind||!isObject(board)||typeof name!=='string'||name.length>80||!range(updated,0,8640000000000000))throw invalid();
 const {pages,design,gap,margin}=board;
 const ratio=ratios.find(item=>item===board.ratio);
 if(!ratio||!count(pages,1,1000)||!range(gap,0,80)||!range(margin,0,160)||!Array.isArray(board.items)||
  (board.overrides!==undefined&&!Array.isArray(board.overrides))||(kind==='layout'&&board.items.length<2))throw invalid();
 const items=board.items.map(print);
 if(!count(design,0,(kind==='layout'?grids(items.length):templates).length-1))throw invalid();
 if(board.spare!==undefined&&!Array.isArray(board.spare))throw invalid();
 if(board.layouts!==undefined&&(!Array.isArray(board.layouts)||board.layouts.length!==pages))throw invalid();
 const layouts=board.layouts?.map((v:unknown)=>{
  if(v===null)return null;
  if(!isObject(v)||!count(v.design,0,7)||!range(v.gap,0,80)||!range(v.margin,0,160))throw invalid();
  return {design:v.design,gap:v.gap,margin:v.margin};
 });
 const paper=background(board.background);
 return {
  kind,name,updated,
  // An unknown scale only affects the next export, so it must not cost the user the project.
  scale:fitScale(ratio,scales.find(item=>item===value.scale)??defaultScale),
  // The cover is drawn again when it is missing.
  ...(typeof cover==='string'&&filePattern.test(cover)?{cover:file(cover)}:{}),
  board:{ratio,pages,design,gap,margin,items,...(layouts?{layouts}:{}),...(board.spare?{spare:board.spare.map(picture)}:{}),...(paper?{background:paper}:{}),...(board.overrides?{overrides:board.overrides.map(background)}:{})},
 };
}
