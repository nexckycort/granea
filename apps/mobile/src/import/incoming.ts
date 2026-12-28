import {finite,isObject} from '../lib/validate';

/** Mirrors the codes and limits of `modules/granea-incoming`. */
const failures=['blocked','unreadable','large','pixels','space'] as const;
export type Failure=typeof failures[number]|'unsupported';
export const maxReceivedFiles=100;
export const maxReceivedBytes=256*1024*1024;

export type Arrival={files:{id:string;name:string}[];failures:Failure[];skipped:number};
/** A copy in the cache that belongs to Granea. RAW files still have to be developed. */
export type ReceivedPhoto={uri:string;name:string;received:'photo'|'raw'};

const isFailure=(value:unknown):value is Failure=>failures.some(code=>code===value);

/** Names come from other apps, and the ids become part of a path. */
export function decodeArrivals(value:unknown):Arrival[]{
 if(!Array.isArray(value))return [];
 return value.filter(isObject).map(({files,failures,skipped})=>({
  files:(Array.isArray(files)?files:[]).filter(isObject).flatMap(({id,name})=>
   typeof id==='string'&&/^[\w-]+$/.test(id)?[{id,name:typeof name==='string'?name:''}]:[]),
  failures:(Array.isArray(failures)?failures:[]).map(code=>isFailure(code)?code:'unreadable'),
  skipped:finite(skipped)?Math.max(0,skipped):0,
 }));
}

/** Bytes `photoFormat` needs from the start of a file. */
export const headerBytes=16;
const photoNames=/\.(jpe?g|png|webp|hei[cf]|tiff?)$/i;

/** Decides by content, because the MIME type and the extension are only what the other app claims. */
export function photoFormat(header:Uint8Array,name:string):{received:'photo'|'raw';extension:string}|null{
 const text=String.fromCharCode(...header.subarray(0,headerBytes));
 if(text.startsWith('\xff\xd8\xff'))return {received:'photo',extension:'jpg'};
 if(text.startsWith('\x89PNG\r\n\x1a\n'))return {received:'photo',extension:'png'};
 if(text.startsWith('RIFF')&&text.slice(8,12)==='WEBP')return {received:'photo',extension:'webp'};
 const brand=text.slice(4,8)==='ftyp'?text.slice(8,12):'';
 if(/^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand))return {received:'photo',extension:'heic'};
 // DNG, CR2, NEF and ARW are TIFF files. The others have headers of their own.
 const tiff=/^(II\*\0|MM\0\*)/.test(text)&&!/\.tiff?$/i.test(name);
 if(!tiff&&brand!=='crx '&&!/^(IIU\0|IIR[OS]|MMOR|FUJIFILM)/.test(text))return null;
 const claimed=photoNames.test(name)?undefined:name.match(/\.([a-z0-9]{2,4})$/i)?.[1];
 return {received:'raw',extension:claimed?.toLowerCase()??'dng'};
}

/** A plain file name with the extension its content calls for. */
export function receivedName(name:string,extension:string){
 const base=(name.split(/[/\\]/).at(-1)??'')
  // Control characters, and the marks that reorder text to disguise an extension.
  .replace(/[\p{Cc}\p{Cf}]/gu,'')
  .replace(/\.[a-z0-9]{2,5}$/i,'')
  .replace(/^[.\s]+/,'').trim();
 return (Array.from(base).slice(0,80).join('').trim()||'IMG')+'.'+extension;
}

const withoutPrivate=(uri:string)=>uri.replace(/^file:\/\/\/private\//,'file:///');
/** Path of a photo iOS left in the Inbox folder of the app, or null for any other URL. */
export function inboxFile(url:string|null,documents:string){
 if(!url?.startsWith('file:///'))return null;
 const inbox=withoutPrivate(documents).replace(/\/*$/,'/')+'Inbox/';
 const uri=withoutPrivate(url).split(/[?#]/)[0]!;
 if(!uri.startsWith(inbox))return null;
 const encoded=uri.slice(inbox.length);
 let name:string;
 try{name=decodeURIComponent(encoded);}catch{return null;}
 return name&&name!=='.'&&name!=='..'&&!/[/\\\0]/.test(name)?{uri,name}:null;
}

/** Links from other apps that carry a file. They never name a screen. */
export const isFileLink=(path:string)=>/^(content|file):/i.test(path);

/** What the user is doing, which decides whether received photos can open right away. */
export type Place='free'|'covered'|'importing'|'busy';
export function placeOf({pathname,modal,importing}:{pathname:string;modal:boolean;importing:boolean}):Place{
 if(importing||pathname==='/import')return 'importing';
 // A draft or a running backup would be lost on dismissal.
 if(pathname==='/settings/feedback'||pathname==='/settings/backup')return modal?'covered':'busy';
 if(pathname==='/'||/^\/settings(\/|$)/.test(pathname))return modal?'covered':'free';
 return 'busy';
}

export type Queue=
 |{kind:'empty'}
 /** `new` has not been offered, `asked` waits for the answer, `later` and `now` are the answers. */
 |{kind:'new'|'asked'|'later'|'now';photos:ReceivedPhoto[]};
export type QueueAction={type:'received';photos:ReceivedPhoto[]}|{type:'asked'|'later'|'now'|'taken'};

export function incomingQueue(state:Queue,action:QueueAction):Queue{
 if(action.type==='received'){
  if(!action.photos.length)return state;
  if(state.kind==='empty')return {kind:'new',photos:action.photos};
  // Photos put off earlier are offered again with the new ones.
  return {kind:state.kind==='later'?'new':state.kind,photos:[...state.photos,...action.photos]};
 }
 if(state.kind==='empty')return state;
 switch(action.type){
  case 'taken':return {kind:'empty'};
  case 'asked':return state.kind==='new'?{...state,kind:'asked'}:state;
  case 'later':
  case 'now':return state.kind==='asked'?{...state,kind:action.type}:state;
 }
}

export type Step='wait'|'import'|'ask'|'notify';
export function nextStep({kind}:Queue,place:Place):Step{
 if(kind==='empty'||kind==='asked'||place==='importing')return 'wait';
 if(place==='free')return 'import';
 if(kind!=='new')return 'wait';
 return place==='busy'?'ask':'notify';
}

/** Lets photos wait outside React, so recreating the screen does not lose them. */
export function createIncoming(){
 let queue:Queue={kind:'empty'};
 const listeners=new Set<()=>void>();
 function dispatch(action:QueueAction){
  const next=incomingQueue(queue,action);
  if(next===queue)return;
  queue=next;
  listeners.forEach(listener=>listener());
 }
 return {
  subscribe(this:void,listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  current:()=>queue,
  dispatch,
  /** Empties the queue, so each photo is imported once. */
  take(){
   const photos=queue.kind==='empty'?[]:queue.photos;
   dispatch({type:'taken'});
   return photos;
  },
 };
}

const messages:Readonly<Record<Failure,string>>={
 blocked:'La otra aplicación no permitió leer la foto.',
 unreadable:'La otra aplicación no permitió leer la foto.',
 large:'La foto supera el tamaño máximo admitido (256 MB).',
 pixels:'La foto supera el tamaño máximo admitido (150 MP).',
 space:'Libera espacio en el dispositivo e inténtalo de nuevo.',
 unsupported:'Granea abre fotos JPEG, PNG, WebP, HEIC y RAW.',
};
/** Each reason once, however many photos share it. */
export const failureMessages=(codes:readonly Failure[])=>[...new Set(codes.map(code=>messages[code]))];
