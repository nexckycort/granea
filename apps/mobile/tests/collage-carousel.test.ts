import {expect,test} from 'bun:test';
import {automaticCarousel,exportReview,reuseDesign} from '../src/collage/carousel';
import {dimensions,ratios,templateBoard,templates} from '../src/collage/composition';
import {addPhotos,fill,localItems,resize} from '../src/collage/designs';
import {decodeProject,encodeProject} from '../src/collage/project-codec';

function photo(i:number,w=1600,h=1000){
 const uri='file:///docs/granea-collages/files/'+i+'.jpg';
 return {uri,preview:uri,sourceWidth:w,sourceHeight:h,zoom:1,horizontal:0,vertical:0};
}

test('the automatic carousel fits landscape and portrait pairs without a crop',()=>{
 const board=automaticCarousel([photo(1),photo(2),photo(3,400,1000),photo(4,400,1000)],'4:5');
 expect(board.pages).toBe(2);
 expect(board.items.map(p=>p.width/p.height)).toEqual([1.6,1.6,.4,.4]);
});
test('all formats keep every photo in order across resizing and project reload',()=>{
 const selection=Array.from({length:37},(_,i)=>photo(i,400+i*100));
 for(const ratio of ratios){
  const board=automaticCarousel(selection,ratio);
  const reopened=decodeProject(encodeProject({kind:'free',name:'Viaje',updated:1,scale:2,board}),'file:///docs/').board;
  const resized=resize(reopened,'21:9');
  expect(resized.items.map(p=>p.photo?.uri)).toEqual(selection.map(p=>p.uri));
  for(let i=0;i<resized.pages;i++){
   const page=localItems(resized,i);
   expect(page.length).toBeGreaterThan(0);
   expect(page.length).toBeLessThanOrEqual(4);
   const [w,h]=dimensions[resized.ratio];
   expect(page.reduce((area,p)=>area+p.width*p.height,0)).toBeCloseTo(w*h);
  }
 }
});
test('review reports the first incomplete page, reserve and enlargement after zoom',()=>{
 const board=fill(templateBoard(templates.indexOf('2026 mes a mes'),'4:5'),[photo(0,1080,1350)]);
 expect(exportReview(board,2)).toEqual({first:1,empty:47,enlarged:0,spare:0});
 board.items[0].photo!.zoom=2;
 board.spare=[photo(1)];
 expect(exportReview(board,2)).toEqual({first:1,empty:47,enlarged:1,spare:1});
});

test('using a saved design starts fresh and leaves the original intact',()=>{
 const board=fill(templateBoard(templates.indexOf('Diario de viaje'),'4:5'),[photo(1),photo(2)]);
 board.background={color:'#abcdef',photo:photo(3)};
 board.overrides=[{color:'#000000',photo:photo(4)}];
 board.spare=[photo(5)];
 const original=JSON.stringify(board);
 const fresh=reuseDesign(board,[photo(6)]);
 expect(fresh.items[0].photo).toEqual(photo(6));
 expect(fresh.items[1].photo).toBeUndefined();
 expect(fresh.items[1].angle).toBe(board.items[1].angle);
 expect(fresh.background).toEqual({color:'#abcdef'});
 expect(fresh.overrides).toEqual([{color:'#000000'}]);
 expect(fresh.spare).toEqual([]);
 expect(JSON.stringify(board)).toBe(original);
});

test('adding photos from the cover fills the panorama and the rest of the spread without piling up',()=>{
 const photos=Array.from({length:7},(_,i)=>photo(i));
 const panorama=templateBoard(templates.indexOf('Horizonte triple'),'4:5');
 expect(addPhotos(panorama,0,[photos[0]]).next.items[0].photo).toBe(photos[0]);
 for(const name of ['Diario de viaje','Entre escenas','Horizonte doble']){
  const board=templateBoard(templates.indexOf(name),'4:5');
  const {next}=addPhotos(board,0,photos);
  expect(next.items.length).toBe(board.items.length);
  expect(next.items.map(p=>p.photo)).toEqual(photos.slice(0,board.items.length));
  expect(next.spare).toEqual(photos.slice(board.items.length));
 }
});
