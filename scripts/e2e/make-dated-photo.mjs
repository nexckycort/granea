// Writes a copy of a JPEG taken on a date, for android-year-review.mjs:
// node scripts/e2e/make-dated-photo.mjs granea-2019.jpg "2019:07:14 18:30:05" +02:00
import {readFileSync,writeFileSync} from 'node:fs';

const [path='granea-2019.jpg',date='2019:07:14 18:30:05',offset='+02:00']=process.argv.slice(2);
const source=readFileSync(new URL('../../apps/mobile/assets/coast.jpg',import.meta.url));
const u16=value=>{const bytes=Buffer.alloc(2);bytes.writeUInt16BE(value);return bytes;};
const u32=value=>{const bytes=Buffer.alloc(4);bytes.writeUInt32BE(value);return bytes;};
const entry=(tag,type,count,value)=>Buffer.concat([u16(tag),u16(type),u32(count),u32(value)]);
const texts=[date,offset].map(text=>Buffer.from(text+'\0','latin1'));
// One directory that only points to the EXIF one, which starts at byte 26.
const data=26+2+2*12+4;
const exif=Buffer.concat([
 Buffer.from('Exif\0\0MM\0*'),u32(8),u16(1),entry(34665,4,1,26),u32(0),
 u16(2),entry(36867,2,texts[0].length,data),entry(36881,2,texts[1].length,data+texts[0].length),u32(0),...texts,
]);
writeFileSync(path,Buffer.concat([source.subarray(0,2),Buffer.from([0xFF,0xE1]),u16(exif.length+2),exif,source.subarray(2)]));
console.log(path+': '+date+' '+offset);
