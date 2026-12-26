import {expect,test} from 'bun:test';
import {freshEdit,type Photo} from '../src/editor/model';
import {newLens} from '../src/lens/lens';
import {nextScan} from '../src/lens/scan-order';
import {createPhotoFinder,hasEveryPhoto} from '../src/library/find-photo';
import {restorePhotos,takePhotos} from '../src/library/remove-photos';

const size=5000;
const make=(id:string,changes:Partial<Photo>={}):Photo=>({id,name:id,preview:id,uri:id,width:1,height:1,created:0,edit:freshEdit(),history:[],...changes} as Photo);

/** A library whose photos count how often their id is read, which is what a search by id costs. */
function counted(photos:Photo[]){
 const state={reads:0};
 const list=photos.map(photo=>{
  const copy={...photo};
  Object.defineProperty(copy,'id',{enumerable:true,get(){state.reads++;return photo.id;}});
  return copy;
 });
 return {list,state,reset:()=>{state.reads=0;}};
}
const library=()=>Array.from({length:size},(_,index)=>make(`p${index}`));
const replace=(photos:Photo[],at:number,changes:Partial<Photo>)=>photos.map((photo,index)=>index===at?{...photo,...changes}:photo);

test('the open photo is found where it was after an edit, without reading the library again',()=>{
 const find=createPhotoFinder(),at=size-10;
 const first=counted(library());
 expect(find(first.list,`p${at}`)).toBe(first.list[at]);
 expect(first.state.reads).toBe(at+1);
 const edited=counted(replace(library(),at,{favorite:true}));
 const found=find(edited.list,`p${at}`);
 expect(found).toBe(edited.list[at]);
 expect(found?.favorite).toBe(true);
 expect(edited.state.reads).toBe(1);
});

test('the open photo is still found after photos are added, removed or another one is opened',()=>{
 const find=createPhotoFinder(),photos=library();
 expect(find(photos,'p40')).toBe(photos[40]);
 const added=[make('new'),...photos];
 expect(find(added,'p40')).toBe(added[41]);
 const fewer=added.filter(photo=>photo.id!=='p3');
 expect(find(fewer,'p40')).toBe(fewer[40]);
 expect(find(fewer,'p3')).toBeUndefined();
 expect(find(fewer,'p41')).toBe(fewer[41]);
 expect(find(fewer.filter(photo=>photo.id!=='p41'),'p41')).toBeUndefined();
 expect(find([],'p40')).toBeUndefined();
 expect(find(photos,'p40')).toBe(photos[40]);
});

test('a few photos are looked for in one reading of the library',()=>{
 const {list,state,reset}=counted(library());
 const ids=['p4990','p4991','p4992','p4993'];
 expect(hasEveryPhoto(list,ids)).toBe(true);
 expect(state.reads).toBe(4994);
 reset();
 expect(hasEveryPhoto(list,[...ids,'gone'])).toBe(false);
 expect(state.reads).toBe(size);
 expect(hasEveryPhoto(list,[])).toBe(true);
 expect(hasEveryPhoto([],['p1'])).toBe(false);
 expect(hasEveryPhoto(list.slice(0,3),['p1','p1'])).toBe(true);
});

test('the next depth scan reads the library once, and not at all past the first photo that waits',()=>{
 const lens={...freshEdit(),lens:{...newLens(),aperture:1.4}};
 const photos=library();
 photos[2]=make('p2',{edit:lens});
 photos[4000]=make('p4000',{edit:lens});
 const {list,state,reset}=counted(photos);
 expect(nextScan(list,null,new Set())?.uri).toBe('p2');
 expect(state.reads).toBe(3);
 reset();
 expect(nextScan(list,'p4500',new Set())?.uri).toBe('p4500');
 expect(state.reads).toBe(4501);
 reset();
 expect(nextScan(list,'gone',new Set())?.uri).toBe('p2');
 expect(state.reads).toBe(size);
 expect(nextScan(list,'p4500',new Set(['p4500']))?.uri).toBe('p2');
 expect(nextScan(list,null,new Set(['p2']))?.uri).toBe('p4000');
 expect(nextScan(list,null,new Set(['p2','p4000']))).toBeUndefined();
 expect(nextScan(list,'p4000',new Set())?.uri).toBe('p4000');
});

test('undo of a removal keeps the order and the photos edited or added meanwhile',()=>{
 const photos=library();
 const removed=takePhotos(photos,new Set(['p1','p3','p4999']));
 const left=photos.filter(photo=>!['p1','p3','p4999'].includes(photo.id));
 const changed=[make('new'),...replace(left,0,{favorite:true}),photos[3]];
 const restored=restorePhotos(changed,removed);
 expect(restored.length).toBe(size+1);
 expect(restored.slice(0,5).map(photo=>photo.id)).toEqual(['new','p1','p0','p2','p4']);
 expect(restored[2].favorite).toBe(true);
 expect(restored.filter(photo=>photo.id==='p3')).toEqual([photos[3]]);
 expect(restored.filter(photo=>photo.id==='p4999').length).toBe(1);
 expect(restorePhotos(left,removed).map(photo=>photo.id)).toEqual(photos.map(photo=>photo.id));
});
