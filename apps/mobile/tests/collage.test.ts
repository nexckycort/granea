import {expect,test} from 'bun:test';
import {aperture,changeDesign,crop,designs,filename,insert,pageCount,pageHeight,slots,start,visibleSlots} from '../src/collage/layout';

const photos=Array.from({length:9},(_,i)=>({uri:String(i),preview:String(i),horizontal:0,vertical:0,zoom:1}));

test('empty slots fill in order and replacement does not shift the following photos',()=>{
 const empty=start('Post','Álbum');
 expect(slots(empty,0)).toHaveLength(3);
 const p=insert(insert(empty,[photos[2]],2),photos.slice(0,2));
 expect(p.photos).toEqual(photos.slice(0,3));
 expect(insert(p,[photos[4]],1).photos).toEqual([photos[0],photos[4],photos[2]]);
});

test('changing design preserves every photo and posts remain one page',()=>{
 for(const format of ['Post','Historia','Carrusel'] as const){
  const p=insert(start(format,'Una instantánea'),photos);
  for(const design of designs){
   const next=changeDesign(p,design);
   expect(next.photos).toEqual(photos);
   const indices=Array.from({length:pageCount(next)},(_,i)=>slots(next,i)).flat().map(slot=>slot.index);
   expect(indices.slice(0,9)).toEqual(photos.map((_,i)=>i));
   if(format==='Post')expect(pageCount(next)).toBe(1);
  }
 }
});

test('album uses the same photo transform on both sides of a carousel cut',()=>{
 const p=insert(start('Carrusel','Álbum'),photos);
 expect(pageCount(p)).toBe(3);
 for(const page of [0,1]){
  const left=slots(p,page)[2],right=visibleSlots(p,page+1)[0];
  expect(left.x+left.width).toBeGreaterThan(1080);
  expect(right).toEqual({...left,x:left.x-1080});
 }
 expect(visibleSlots({...p,format:'Historia'},1)).toHaveLength(3);
 expect(slots({...p,framed:false},0).every(s=>s.angle===0&&s.inset===0)).toBe(true);
});

test('cropping fills the aperture without stretching at the limits of pan and zoom',()=>{
 for(const design of designs)for(const slot of slots(start('Historia',design),0)){
  const box=aperture(slot);
  for(const offset of [-1,0,1]){
   const rect=crop(box,1200,800,{...photos[0],horizontal:offset,vertical:offset,zoom:1.5});
   expect(rect.width/rect.height).toBeCloseTo(1.5);
   expect(rect.x).toBeLessThanOrEqual(box.x);
   expect(rect.x+rect.width+.001).toBeGreaterThanOrEqual(box.x+box.width);
   expect(rect.y+rect.height+.001).toBeGreaterThanOrEqual(box.y+box.height);
  }
 }
});

test('JPG output has format-specific dimensions and ordered names',()=>{
 expect(pageHeight('Historia')).toBe(1920);
 expect(pageHeight('Post')).toBe(1350);
 expect(pageHeight('Carrusel')).toBe(1350);
 expect(filename('a',0,1)).toBe('Granea-a.jpg');
 expect(filename('a',2,3)).toBe('Granea-a-03.jpg');
});

test('photo strip stacks four shots without overlap and continues on the next story',()=>{
 const p=insert(start('Historia','Fotomatón'),photos.slice(0,5));
 expect(pageCount(p)).toBe(2);
 const strip=slots(p,0);
 expect(strip).toHaveLength(4);
 for(const [i,slot] of strip.entries()){
  expect(slot.x).toBe(strip[0].x);
  if(i)expect(slot.y).toBeGreaterThan(strip[i-1].y+strip[i-1].height);
 }
 expect(slots(p,1)[0].index).toBe(4);
});

test('retaking the second shot on page two leaves both strips in order',()=>{
 const original=insert(start('Historia','Fotomatón'),photos.slice(0,8));
 const index=slots(original,1)[1].index;
 const result=insert(original,[photos[8]],index);
 expect(result.photos.map(p=>p?.uri)).toEqual(['0','1','2','3','4','8','6','7']);
 expect(original.photos[5]).toBe(photos[5]);
});
