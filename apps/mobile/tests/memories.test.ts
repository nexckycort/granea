import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit,type Photo} from '../src/editor/model';
import {collections,layout,pageCapacity,pageHeight,templates} from '../src/memories/groups';

const now=new Date(2026,0,3);
function photo(id:string,date:Date,albumId?:string):Photo{
 return {id,name:id,uri:id,preview:id,width:900,height:600,created:date.getTime(),favorite:id==='a',albumId,edit:freshEdit(),history:[]};
}
test('memories use local month boundaries and keep rolls together across years',()=>{
 const photos=[photo('a',new Date(2025,0,31),'roll-1'),photo('b',new Date(2025,11,31),'other'),photo('c',now,'roll-1')];
 assert.deepEqual(collections(photos,'Por mes',now).map(g=>g.id),['2026-01','2025-12','2025-01']);
 assert.deepEqual(collections(photos,'Hace un año',now)[0].photos,[photos[0]]);
 assert.deepEqual(collections(photos,'Favoritas',now)[0].photos,[photos[0]]);
 assert.deepEqual(collections(photos,'Rollos',now)[0].photos,[photos[2],photos[0]]);
 assert.deepEqual(photos.map(p=>p.id),['a','b','c']);
});
test('both templates fit rotated photos and every partial page without cropping',()=>{
 for(const template of templates){
  for(let count=0;count<=pageCapacity(template);count++){
   const photos=Array.from({length:count},(_,i)=>photo(String(i),now));
   for(const p of photos)p.edit.rotation=90;
   const cells=layout(photos,template);
   assert.equal(cells.length,count);
   for(const {x,y,width,height} of cells){
    assert.ok(x>=0&&y>=0&&x+width<=1080&&y+height<=pageHeight(template));
    assert.ok(Math.abs(width/height-2/3)<.0001);
   }
  }
 }
});
