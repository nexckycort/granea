// Writes an uncompressed Bayer DNG for android-raw.mjs: node scripts/e2e/make-dng.mjs granea-raw.dng
// Left to right it goes from black to clipped, over a gray, a red and a blue band.
import {writeFileSync} from 'node:fs';

const [path='granea-raw.dng']=process.argv.slice(2);
const width=3000,height=2000;
const neutral=[.9,1,.8];
const bands=[[1,1,1],[1,.25,.2],[.2,.35,1]];
const sensor=Buffer.alloc(width*height*2);
for(let y=0;y<height;y++){
 const band=bands[Math.floor(y/height*bands.length)];
 for(let x=0;x<width;x++){
  const color=(y&1)+(x&1);
  sensor.writeUInt16LE(Math.round(Math.min(1,neutral[color]*band[color]*(x/width)*1.2)*65535),(y*width+x)*2);
 }
}
const short=3,long=4,rational=5,byte=1,signed=10;
const tags=[
 [254,long,[0]],[256,long,[width]],[257,long,[height]],[258,short,[16]],[259,short,[1]],[262,short,[32803]],
 [273,long,[8]],[274,short,[1]],[277,short,[1]],[278,long,[height]],[279,long,[sensor.length]],
 [33421,short,[2,2]],[33422,byte,[0,1,1,2]],[50706,byte,[1,4,0,0]],[50708,2,[...Buffer.from('Granea QA\0')]],
 [50721,signed,[3.2404542,-1.5371385,-.4985314,-.969266,1.8760108,.041556,.0556434,-.2040259,1.0572252]],
 [50728,rational,neutral],[50778,short,[21]],
];
const size=type=>({1:1,2:1,3:2,4:4,5:8,10:8})[type];
const directory=8+sensor.length;
const head=Buffer.from([73,73,42,0,0,0,0,0]);
head.writeUInt32LE(directory,4);
const table=Buffer.alloc(2+tags.length*12+4);
table.writeUInt16LE(tags.length);
const spill=[];
let end=directory+table.length;
tags.forEach(([id,type,values],index)=>{
 const data=Buffer.alloc(Math.max(4,size(type)*values.length));
 values.forEach((value,at)=>{
  if(size(type)===1)data.writeUInt8(value,at);
  else if(type===short)data.writeUInt16LE(value,at*2);
  else if(type===long)data.writeUInt32LE(value,at*4);
  else{data.writeInt32LE(Math.round(value*1e6),at*8);data.writeInt32LE(1e6,at*8+4);}
 });
 const at=2+index*12;
 table.writeUInt16LE(id,at);table.writeUInt16LE(type,at+2);table.writeUInt32LE(values.length,at+4);
 if(data.length<=4)data.copy(table,at+8);
 else{table.writeUInt32LE(end,at+8);spill.push(data);end+=data.length;}
});
writeFileSync(path,Buffer.concat([head,sensor,table,...spill]));
console.log(path+': '+width+'x'+height);
