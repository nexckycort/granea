import {finite} from '../lib/validate';

/** Reads part of a file. Returns fewer bytes only at the end of it. */
export type ReadBytes=(offset:number,length:number)=>Promise<Uint8Array>;
export type DatedPhoto={created:number;takenAt?:number|null};

const day=24*60*60*1000;
/** Scanned photos can carry dates from long before digital cameras. */
const earliest=Date.UTC(1900,0,1);
/** Fixed instead of relative to now, so a phone with its clock set back does not lose dates it already saved. */
const latestStored=Date.UTC(2100,0,1);

/** When the photo was taken, or when it was added to Granea if nobody knows. */
export const captureDate=(photo:DatedPhoto)=>photo.takenAt??photo.created;

/** `null` means the file was checked and has no date. Anything else that is not a date is checked again. */
export function storedCaptureDate(value:unknown):number|null|undefined{
 if(value===null)return null;
 return finite(value)&&value>=earliest&&value<latestStored?Math.round(value):undefined;
}

/**
 * EXIF writes local wall time. With an offset it names one instant. Without it, the photo is assumed to be from the time
 * zone of the phone. A camera clock can run ahead a little, but a photo cannot come from next week.
 */
export function parseExifDate(date:string,offset='',now=Date.now()):number|null{
 const match=/^(\d{4})[:\-/](\d\d)[:\-/](\d\d)[ T](\d\d):(\d\d):(\d\d)/.exec(date.trim());
 if(!match)return null;
 const [year=0,month=0,dayOfMonth=0,hour=0,minute=0,second=0]=match.slice(1).map(Number);
 if(year<1900||hour>23||minute>59||second>59)return null;
 const wall=Date.UTC(year,month-1,dayOfMonth,hour,minute,second);
 const check=new Date(wall);
 if(check.getUTCMonth()!==month-1||check.getUTCDate()!==dayOfMonth)return null;
 const shift=offsetMinutes(offset);
 const time=shift===undefined?new Date(year,month-1,dayOfMonth,hour,minute,second).getTime():wall-shift*60_000;
 return time>=earliest&&time<=now+2*day?time:null;
}

function offsetMinutes(value:string){
 const text=value.trim();
 if(text==='Z')return 0;
 const match=/^([+-])(\d\d):(\d\d)$/.exec(text);
 if(!match)return;
 const minutes=Number(match[2])*60+Number(match[3]);
 return minutes>14*60||Number(match[3])>59?undefined:match[1]==='-'?-minutes:minutes;
}

/** Thrown when a file ends early or lies about its size. The photo is fine, it just has no readable date. */
class Malformed extends Error{}
type Reader=ReturnType<typeof reader>;
const chunkSize=8192;

/** One small read usually covers the whole search, because cameras write the date near the start of the file. */
function reader(read:ReadBytes){
 let start=0,chunk:Uint8Array=new Uint8Array(0);
 const bytes=async(offset:number,length:number)=>{
  if(length>65536)throw new Malformed();
  if(offset<start||offset+length>start+chunk.length){
   chunk=await read(offset,Math.max(length,chunkSize));
   start=offset;
  }
  const found=chunk.subarray(offset-start,offset-start+length);
  if(found.length<length)throw new Malformed();
  return found;
 };
 const number=async(offset:number,size:number,little=false)=>unsigned(await bytes(offset,size),0,size,little);
 const ascii=async(offset:number,length:number)=>String.fromCharCode(...await bytes(offset,length));
 return {bytes,number,ascii};
}

function unsigned(bytes:Uint8Array,offset:number,size:number,little:boolean){
 let value=0;
 for(let index=0;index<size;index++)value=value*256+(bytes[offset+(little?size-1-index:index)]??0);
 return value;
}

const exifPointer=34665,dateTimeOriginal=36867,offsetTimeOriginal=36881;

/** Reads only the original date and its offset. The location directory of the photo is never opened. */
async function tiffDate(file:Reader,base:number):Promise<number|null>{
 const order=await file.ascii(base,2);
 if(order!=='II'&&order!=='MM')return null;
 const little=order==='II';
 const directory=async(offset:number)=>{
  const count=await file.number(offset,2,little);
  const entries=await file.bytes(offset+2,count*12);
  const text=async(tag:number)=>{
   for(let at=0;at<entries.length;at+=12){
    if(unsigned(entries,at,2,little)!==tag||unsigned(entries,at+2,2,little)!==2)continue;
    const length=unsigned(entries,at+4,4,little);
    if(length>64)return '';
    const value=length<=4?String.fromCharCode(...entries.subarray(at+8,at+8+length)):await file.ascii(base+unsigned(entries,at+8,4,little),length);
    return value.split('\0')[0]??'';
   }
   return '';
  };
  const pointer=()=>{
   for(let at=0;at<entries.length;at+=12)if(unsigned(entries,at,2,little)===exifPointer)return unsigned(entries,at+8,4,little);
   return 0;
  };
  return {date:async()=>parseExifDate(await text(dateTimeOriginal),await text(offsetTimeOriginal)),pointer};
 };
 const main=await directory(base+await file.number(base+4,4,little));
 const pointer=main.pointer();
 // Most files keep the date in the EXIF directory. Some DNG files have it in the first one.
 return (pointer?await (await directory(base+pointer)).date():null)??await main.date();
}

async function jpegDate(file:Reader,base:number){
 let at=base+2;
 for(let segment=0;segment<64;segment++){
  const marker=await file.bytes(at,2);
  if(marker[0]!==0xFF)return null;
  const kind=marker[1]??0;
  if(kind===0xFF){at++;continue;}
  if(kind===0xDA||kind===0xD9)return null;
  if(kind===0xE1&&await file.number(at+2,2)>=16&&await file.ascii(at+4,6)==='Exif\0\0')return tiffDate(file,at+10);
  at+=2+await file.number(at+2,2);
 }
 return null;
}

async function pngDate(file:Reader){
 let at=8;
 for(let chunk=0;chunk<64;chunk++){
  const kind=await file.ascii(at+4,4);
  if(kind==='eXIf')return tiffDate(file,at+8);
  if(kind==='IDAT'||kind==='IEND')return null;
  at+=12+await file.number(at,4);
 }
 return null;
}

async function webpDate(file:Reader){
 let at=12;
 for(let chunk=0;chunk<512;chunk++){
  if(await file.ascii(at,4)==='EXIF')return tiffDate(file,await file.ascii(at+8,6)==='Exif\0\0'?at+14:at+8);
  const size=await file.number(at+4,4,true);
  at+=8+size+size%2;
 }
 return null;
}

type Box={kind:string;body:number;end:number};
/** Finds a box of an ISO media file, such as HEIC or CR3, between two positions. */
async function findBox(file:Reader,kind:string,from:number,to:number):Promise<Box|undefined>{
 let at=from;
 for(let index=0;index<64&&at+8<=to;index++){
  const short=await file.number(at,4),head=short===1?16:8;
  const name=await file.ascii(at+4,4);
  const size=short===1?await file.number(at+8,8):short;
  const end=size===0?to:at+size;
  if(size!==0&&size<head||end>to)return;
  if(name===kind)return {kind,body:at+head,end};
  at=end;
 }
 return;
}

async function heifDate(file:Reader,end:number){
 const canon=await findBox(file,'moov',0,end);
 if(canon){
  // CR3 keeps the EXIF directory as a TIFF file of its own, inside a box that starts with its 16-byte name.
  const own=await findBox(file,'uuid',canon.body,canon.end);
  const exif=own&&await findBox(file,'CMT2',own.body+16,own.end);
  return exif?tiffDate(file,exif.body):null;
 }
 const meta=await findBox(file,'meta',0,end);
 if(!meta)return null;
 const items=await findBox(file,'iinf',meta.body+4,meta.end);
 const places=await findBox(file,'iloc',meta.body+4,meta.end);
 if(!items||!places)return null;
 const id=await exifItem(file,items);
 const place=id===undefined?undefined:await itemOffset(file,places,id);
 if(place===undefined)return null;
 // The item starts with the distance to the TIFF header.
 return tiffDate(file,place+4+await file.number(place,4));
}

async function exifItem(file:Reader,{body,end}:Box){
 let at=body+(await file.number(body,1)===0?6:8);
 for(let index=0;index<4096&&at+8<=end;index++){
  const size=await file.number(at,4);
  if(size<8)return;
  const version=await file.number(at+8,1);
  const wide=version===3?4:2;
  if(version>=2&&await file.ascii(at+14+wide,4)==='Exif')return file.number(at+12,wide);
  at+=size;
 }
 return;
}

async function itemOffset(file:Reader,{body,end}:Box,wanted:number){
 const version=await file.number(body,1),sizes=await file.number(body+4,2);
 const offsetSize=sizes>>12,lengthSize=sizes>>8&15,baseSize=sizes>>4&15,indexSize=version?sizes&15:0;
 const wide=version===2?4:2;
 let at=body+6+wide;
 for(let index=0;index<4096&&at<end;index++){
  const id=await file.number(at,wide);
  const method=version?await file.number(at+wide,2)&15:0;
  at+=wide+(version?2:0)+2;
  const base=baseSize?await file.number(at,baseSize):0;
  const extents=await file.number(at+baseSize,2);
  at+=baseSize+2;
  if(id===wanted)return method===0&&extents?base+(offsetSize?await file.number(at+indexSize,offsetSize):0):undefined;
  at+=extents*(indexSize+offsetSize+lengthSize);
 }
 return;
}

/**
 * Finds the original capture date in a JPEG, PNG, WebP, HEIC, DNG or camera RAW file. The content decides the format,
 * because pickers rename files. Resolves to null when there is none, and rejects only when the file cannot be read.
 */
export async function findCaptureDate(read:ReadBytes,size:number):Promise<number|null>{
 const file=reader(read);
 try{
  const start=await file.ascii(0,16);
  if(start.startsWith('\xFF\xD8'))return await jpegDate(file,0);
  if(start.startsWith('\x89PNG'))return await pngDate(file);
  if(start.startsWith('RIFF')&&start.slice(8,12)==='WEBP')return await webpDate(file);
  if(start.slice(4,8)==='ftyp')return await heifDate(file,size);
  if(start.startsWith('FUJIFILMCCD-RAW'))return await jpegDate(file,await file.number(84,4));
  return await tiffDate(file,0);
 }catch(error){
  if(error instanceof Malformed)return null;
  throw error;
 }
}
