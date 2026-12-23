import {expect,test} from 'bun:test';
import {captureDate,findCaptureDate,parseExifDate,storedCaptureDate} from '../src/library/capture-date';
import {cr3,heic,jpeg,png,raf,tiff,webp} from './fixtures/dated-files';

const now=Date.UTC(2026,5,1);
const instant=Date.UTC(2024,6,14,16,30,5);
const text='2024:07:14 18:30:05';

function find(bytes:Uint8Array){
 let read=0;
 return findCaptureDate((offset,length)=>{const part=new Uint8Array(bytes).slice(offset,offset+length);read+=part.length;return Promise.resolve(part);},bytes.length).then(date=>({date,read}));
}

test('an offset names one instant and its absence means the time zone of the phone',()=>{
 expect(parseExifDate(text,'+02:00',now)).toBe(instant);
 expect(parseExifDate(text,'-05:30',now)).toBe(Date.UTC(2024,6,15,0,0,5));
 expect(parseExifDate(text,'Z',now)).toBe(Date.UTC(2024,6,14,18,30,5));
 const local=new Date(2024,6,14,18,30,5).getTime();
 for(const offset of ['','   :  ','+99:00','+02:75','CEST'])expect(parseExifDate(text,offset,now)).toBe(local);
 expect(parseExifDate('2024-07-14T18:30:05','',now)).toBe(local);
});

test('dates without an offset keep their day in every time zone',()=>{
 const script="import {parseExifDate} from './src/library/capture-date.ts';const d=new Date(parseExifDate('2023:12:31 23:59:30'));console.log(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),parseExifDate('2023:12:31 23:59:30','+00:00'));";
 for(const TZ of ['Pacific/Kiritimati','America/Bogota','UTC','Asia/Kolkata']){
  const result=Bun.spawnSync([process.execPath,'-e',script],{env:{...process.env,TZ},cwd:import.meta.dir+'/..'});
  expect(result.stdout.toString().trim()).toBe('2023 11 31 23 '+Date.UTC(2023,11,31,23,59,30));
 }
});

test('impossible, empty and future dates are rejected',()=>{
 for(const value of ['','0000:00:00 00:00:00','    :  :     :  :  ','2024:13:01 10:00:00','2023:02:29 10:00:00','2024:02:00 10:00:00','2024:02:10 24:00:00','2024:02:10 10:60:00','1899:12:31 10:00:00','2026:06:10 10:00:00','9999:01:01 00:00:00','yesterday'])
  expect(parseExifDate(value,'',now)).toBeNull();
 expect(parseExifDate('2024:02:29 10:00:00','',now)).not.toBeNull();
 expect(parseExifDate('1962:08:03 10:00:00','Z',now)).toBe(Date.UTC(1962,7,3,10));
 // A camera set to another time zone can be some hours ahead.
 expect(parseExifDate('2026:06:01 14:00:00','Z',now)).not.toBeNull();
});

test('stored dates are validated without depending on the clock of the phone',()=>{
 expect(storedCaptureDate(instant)).toBe(instant);
 expect(storedCaptureDate(null)).toBeNull();
 for(const value of [undefined,Number.NaN,Infinity,-Infinity,'2024',{},Date.UTC(2100,0,1),Date.UTC(1899,11,31),8.64e15,1e30])expect(storedCaptureDate(value)).toBeUndefined();
 expect(captureDate({created:5})).toBe(5);
 expect(captureDate({created:5,takenAt:null})).toBe(5);
 expect(captureDate({created:5,takenAt:0})).toBe(0);
});

test('the date is found in every format Granea imports, reading little of the file',async()=>{
 const offset='+02:00';
 const files={jpeg:jpeg(tiff(text,{offset})),little:jpeg(tiff(text,{offset,little:true})),png:png(tiff(text,{offset})),webp:webp(tiff(text,{offset})),
  heic:heic(tiff(text,{offset})),dng:tiff(text,{offset,little:true}),flat:tiff(text,{offset,flat:true}),cr3:cr3(tiff(text,{offset,flat:true})),raf:raf(tiff(text,{offset}))};
 for(const [name,bytes] of Object.entries(files)){
  const {date,read}=await find(Buffer.concat([bytes,Buffer.alloc(200_000)]));
  expect([name,date]).toEqual([name,instant]);
  expect(read).toBeLessThan(20_000);
 }
});

test('files without a date or with damaged metadata have none and never hang',async()=>{
 const good=jpeg(tiff(text));
 for(const bytes of [jpeg(),png(),Buffer.alloc(0),Buffer.alloc(5000),Buffer.from('not an image'),jpeg(tiff('0000:00:00 00:00:00')),Buffer.from('II*\0\xFF\xFF\xFF\xFF','latin1')])
  expect((await find(bytes)).date).toBeNull();
 for(let length=0;length<good.length-80;length+=3)expect((await find(good.subarray(0,length))).date).toBeNull();
 for(const source of [good,heic(tiff(text)),cr3(tiff(text,{flat:true})),webp(tiff(text)).subarray(20_000)])
  for(let at=0;at<Math.min(source.length,700);at++){
   const broken=Buffer.from(source);broken[at]=0xFF;
   const {date}=await find(broken);
   expect(date===null||Number.isFinite(date)).toBe(true);
  }
});

test('a file that cannot be read is an error, not a photo without a date',async()=>{
 await expect(findCaptureDate(()=>Promise.reject(new Error('gone')),10)).rejects.toThrow('gone');
});
