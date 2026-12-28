/** Builds the smallest files that carry an EXIF date, the way cameras and phones store them. */
const latin=(text:string)=>Buffer.from(text,'latin1');
const u16=(value:number,little=false)=>{const bytes=Buffer.alloc(2);if(little)bytes.writeUInt16LE(value);else bytes.writeUInt16BE(value);return bytes;};
const u32=(value:number,little=false)=>{const bytes=Buffer.alloc(4);if(little)bytes.writeUInt32LE(value);else bytes.writeUInt32BE(value);return bytes;};

type Options={little?:boolean;offset?:string;/** Puts the date in the first directory, as CR3 and some DNG files do. */flat?:boolean};
export function tiff(date:string,{little=false,offset,flat=false}:Options={}){
 const texts=[[36867,date],...(offset?[[36881,offset]]:[])] as [number,string][];
 // A location directory that points outside the file. Following it would fail.
 const extra:Buffer[]=flat?[]:[Buffer.concat([u16(34853,little),u16(4,little),u32(1,little),u32(0xFFFFFF,little)])];
 const directory=(start:number,entries:[number,string][],others:Buffer[])=>{
  let at=start+2+(entries.length+others.length)*12+4;
  const data:Buffer[]=[];
  const rows=entries.map(([tag,text])=>{
   const value=latin(text+'\0');
   const row=Buffer.concat([u16(tag,little),u16(2,little),u32(value.length,little),u32(at,little)]);
   data.push(value);at+=value.length;
   return row;
  });
  return Buffer.concat([u16(rows.length+others.length,little),...others,...rows,u32(0,little),...data]);
 };
 const head=Buffer.concat([latin(little?'II':'MM'),u16(42,little),u32(8,little)]);
 if(flat)return Buffer.concat([head,directory(8,texts,extra)]);
 const second=8+2+24+4;
 const pointer=Buffer.concat([u16(34665,little),u16(4,little),u32(1,little),u32(second,little)]);
 return Buffer.concat([head,directory(8,[],[pointer,...extra]),directory(second,texts,[])]);
}

const segment=(marker:number,body:Buffer)=>Buffer.concat([Buffer.from([0xFF,marker]),u16(body.length+2),body]);
export const jpeg=(exif?:Buffer)=>Buffer.concat([Buffer.from([0xFF,0xD8]),segment(0xE0,latin('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')),
 ...(exif?[segment(0xE1,latin('http://ns.adobe.com/xap/1.0/\0<x/>')),segment(0xE1,Buffer.concat([latin('Exif\0\0'),exif]))]:[]),segment(0xDA,Buffer.alloc(40)),Buffer.from([0xFF,0xD9])]);

const pngChunk=(kind:string,body:Buffer)=>Buffer.concat([u32(body.length),latin(kind),body,u32(0)]);
export const png=(exif?:Buffer)=>Buffer.concat([latin('\x89PNG\r\n\x1a\n'),pngChunk('IHDR',Buffer.alloc(13)),...(exif?[pngChunk('eXIf',exif)]:[]),pngChunk('IDAT',Buffer.alloc(30)),pngChunk('IEND',Buffer.alloc(0))]);

const riff=(kind:string,body:Buffer)=>Buffer.concat([latin(kind),u32(body.length,true),body,Buffer.alloc(body.length%2)]);
export const webp=(exif:Buffer,payload=20_001)=>Buffer.concat([latin('RIFF'),u32(0,true),latin('WEBP'),riff('VP8 ',Buffer.alloc(payload)),riff('EXIF',exif)]);

const box=(kind:string,...body:Buffer[])=>{const content=Buffer.concat(body);return Buffer.concat([u32(content.length+8),latin(kind),content]);};
export function heic(exif:Buffer){
 const infe=(id:number,kind:string)=>box('infe',Buffer.from([2,0,0,0]),u16(id),u16(0),latin(kind+'\0'));
 const build=(offset:number)=>Buffer.concat([
  box('ftyp',latin('heic\0\0\0\0mif1heic')),
  box('meta',u32(0),box('hdlr',Buffer.alloc(24)),box('iinf',u32(0),u16(2),infe(1,'hvc1'),infe(7,'Exif')),
   box('iloc',Buffer.from([1,0,0,0,0x44,0x00]),u16(2),
    ...[[1,offset],[7,offset+40]].map(([id=0,at=0])=>Buffer.concat([u16(id),u16(0),u16(0),u16(1),u32(at),u32(40)])))),
 ]);
 const start=build(0).length+8;
 return Buffer.concat([build(start),box('mdat',Buffer.alloc(40),u32(6),latin('Exif\0\0'),exif)]);
}
export const cr3=(exif:Buffer)=>Buffer.concat([box('ftyp',latin('crx \0\0\0\x01crx isom')),box('moov',box('uuid',Buffer.alloc(16,1),box('CNCV',Buffer.alloc(30)),box('CMT1',Buffer.alloc(8)),box('CMT2',exif)))]);
export const raf=(exif:Buffer)=>{const head=Buffer.alloc(148);head.write('FUJIFILMCCD-RAW 0201',0,'latin1');head.writeUInt32BE(148,84);return Buffer.concat([head,jpeg(exif)]);};
