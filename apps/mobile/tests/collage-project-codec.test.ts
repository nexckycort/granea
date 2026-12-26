import {expect,test} from 'bun:test';
import {annual,recap,changePage,arrange,template,templateBoard,type Board} from '../src/collage/composition';
import {IncompatibleProject,collageFiles,decodeProject,encodeProject,projectFiles,type CollageProject} from '../src/collage/project-codec';
import {defaultFraming} from '../src/composition/composition';
import {freshEdit,type Photo} from '../src/editor/model';
import type {CubeLut} from '../src/presets/cube-lut';

const root='file:///old/Documents/',file=(name:string)=>root+collageFiles+'/'+name;
const lut:CubeLut={edge:2,data:Buffer.from(Uint8Array.from({length:32},(_,i)=>i%4===3?255:i*8)).toString('base64'),domainMin:[0,0,0],domainMax:[1,1,1]};
const edit:Photo['edit']={
 ...freshEdit(),filter:'N200',contrast:12,crop:'3:4',
 composition:{kind:'double-exposure',source:{uri:file('second.jpg'),preview:file('second-preview.jpg'),width:800,height:600},first:defaultFraming,second:defaultFraming,blend:'Screen',opacity:60,swapped:false},
};
const source:Photo={id:'library',uri:file('a.jpg'),preview:file('a-preview.jpg'),name:'Playa',width:4000,height:3000,created:5,favorite:false,edit,history:[{name:'Original',edit:freshEdit(),time:1},{name:'Color',edit,time:2}]};
const edited={uri:source.uri,preview:file('render.png'),source,sourceWidth:4000,sourceHeight:3000,zoom:1.4,horizontal:-.2,vertical:.5};
const picked={uri:file('b.heic'),preview:file('b.jpg'),sourceWidth:3000,sourceHeight:4000,zoom:1,horizontal:0,vertical:0};
const board:Board={
 ...templateBoard(13,'3:4'),background:{color:'#ffccd4',photo:picked},overrides:[undefined,{color:'#000000'}],
};
board.items=board.items.map((item,i)=>({...item,...(i<2?{photo:{...edited,zoom:1+i}}:i===2?{photo:picked,locked:true}:{})}));
const project:CollageProject={kind:'free',name:'Verano',updated:1234,scale:3,cover:file('cover.jpg'),board};
type Saved=Record<string,unknown>&{board:Record<string,unknown>&{items:Record<string,unknown>[]};library:{photos:Record<string,unknown>[]}};
const saved=()=>JSON.parse(encodeProject(project)) as Saved;

test('a project survives a restart in a container that moved, with every photo, edit and page',()=>{
 const raw=encodeProject(project);
 expect(raw).not.toContain('file:');
 const next='file:///new/Documents/';
 const result=decodeProject(raw,next);
 const moved=JSON.parse(JSON.stringify({...project,board:{...board,items:board.items.map(item=>item.photo&&'source' in item.photo?{...item,photo:{...item.photo,source:{...source,id:'p0'}}}:item)}}).replaceAll(root,next)) as CollageProject;
 // Pages without their own background stay empty instead of null.
 expect(JSON.parse(JSON.stringify(result))).toEqual(moved);
 expect(result.board.overrides?.[0]).toBeUndefined();
 // Both frames show one photo, which is stored once.
 expect((JSON.parse(raw) as Saved).library.photos).toHaveLength(1);
 expect(result.board.items[0].photo?.source).toBe(result.board.items[1].photo?.source);
 expect(encodeProject(result)).toBe(raw);
});

test('LUT tables are stored once however many steps use them',()=>{
 const layered={...edit,layers:[{id:'l',type:'cube-lut' as const,amount:100,intensity:100,enabled:true,lut}]};
 const photo={...source,edit:layered,history:[source.history[0],{name:'LUT',edit:layered,time:2}]};
 const raw=encodeProject({...project,board:{...board,items:[{...board.items[0],photo:{...edited,source:photo}}]}});
 expect(raw.split(lut.data)).toHaveLength(2);
 expect(decodeProject(raw,root).board.items[0].photo?.source?.edit.layers?.[0].lut?.data).toBe(lut.data);
});

test('cleanup knows every file of a project, including the second photo of a composition',()=>{
 expect([...projectFiles(project)].map(uri=>uri.slice(file('').length)).sort()).toEqual(['a-preview.jpg','a.jpg','b.heic','b.jpg','cover.jpg','render.png','second-preview.jpg','second.jpg']);
});

test('a file outside the project folder is never saved',()=>{
 for(const uri of ['file:///old/cache/ImagePicker/a.jpg',root+'granea-photos/a.jpg',root+collageFiles+'/../../x.jpg'])
  expect(()=>encodeProject({...project,board:{...board,background:{color:'#ffffff',photo:{...picked,uri}}}})).toThrow();
});

test('layouts keep their grid and reject a design their photo count does not have',()=>{
 const items=Array.from({length:3},()=>({...template(0,'4:5')[0],frame:0,photo:picked}));
 const layout:CollageProject={...project,kind:'layout',board:arrange({items,ratio:'4:5',design:2,pages:1,gap:12,margin:20})};
 expect(decodeProject(encodeProject(layout),root).board).toEqual(layout.board);
 expect(()=>decodeProject(encodeProject({...layout,board:{...layout.board,design:40}}),root)).toThrow();
});

test('damaged data rejects the whole project instead of dropping part of it',()=>{
 const change=(edits:(value:Saved)=>void)=>{const value=saved();edits(value);return JSON.stringify(value);};
 expect(()=>decodeProject(change(()=>{}),root)).not.toThrow();
 const damages:((value:Saved)=>void)[]=[
  value=>{value.kind='other';},value=>{value.name=4;},value=>{value.updated=-1;},
  value=>{value.board.ratio='5:4';},value=>{value.board.pages=0;},value=>{value.board.pages=1.5;},value=>{value.board.design=99;},
  value=>{Object.assign(value.board,{items:'none'});},value=>{value.board.gap=null;},value=>{value.board.overrides={};},
  value=>{value.board.background={color:'red'};},
  value=>{value.board.items[0].width=0;},value=>{value.board.items[0].frame=13;},value=>{value.board.items[0].x=null;},
  value=>{value.board.items[0].photo=null;},
  value=>{value.board.items[0].photo={...value.board.items[0].photo as object,uri:'../secret.jpg'};},
  value=>{value.board.items[0].photo={...value.board.items[0].photo as object,zoom:0};},
  value=>{value.board.items[0].photo={...value.board.items[0].photo as object,source:'p9'};},
  value=>{value.library.photos=[];},value=>{value.library.photos[0].width=0;},
  value=>{value.library.photos[0].uri='granea-photos/a.jpg';},
 ];
 for(const damage of damages)expect(()=>decodeProject(change(damage),root)).toThrow();
 for(const raw of ['','null','[]','{'])expect(()=>decodeProject(raw,root)).toThrow();
});

test('a newer format is told apart from damage, and details that can be rebuilt never block a project',()=>{
 expect(()=>decodeProject(JSON.stringify({...saved(),version:2}),root)).toThrow(IncompatibleProject);
 const result=decodeProject(JSON.stringify({...saved(),scale:7,cover:'elsewhere.jpg'}),root);
 expect(result.scale).toBe(2);
 expect(result.cover).toBeUndefined();
});

import {addPhotos,placeSpare,fill,gridBoard,localItems,redesign,resize} from '../src/collage/designs';

test('Recap fills chronologically, keeps the thirteenth photo and restores mixed pages',()=>{
 const photos=Array.from({length:13},(_,i)=>({...picked,uri:file('month'+i+'.jpg')}));
 const initial=fill(templateBoard(recap,'4:5'),photos);
 expect(initial.items.map(p=>p.month)).toEqual(Array.from({length:12},(_,i)=>i));
 for(let page=0;page<3;page++){
  const n=2*page;
  expect(localItems(initial,page).map(p=>p.photo?.uri)).toEqual([n,n+1,n+6,n+7].map(i=>photos[i].uri));
 }
 const mixed=redesign(initial,1,gridBoard(2,'1:1'));
 const moved=changePage(resize(mixed,'21:9'),1,'right');
 const saved=decodeProject(encodeProject({...project,board:moved}),root);
 expect(saved.board.layouts?.[2]?.design).toBe(0);
 expect(saved.board.spare?.length).toBe(3);
 expect(saved.board.items.filter(p=>p.month!==undefined)).toHaveLength(8);
 for(const photo of photos)expect(projectFiles(saved).has(photo.uri)).toBe(true);
 const restored=redesign(saved.board,2,gridBoard(5,'4:5'));
 expect(restored.spare).toEqual([]);
 expect(localItems(restored,2)).toHaveLength(5);
});

test('Recap preserves month order after a layer move and exchanges the reserve without losing edits',()=>{
 const board=templateBoard(recap,'4:5');
 board.items.reverse();
 const {next}=addPhotos(board,2,[edited,picked]);
 expect(next.items[11].photo).toBe(edited);
 expect(next.items[10].photo).toBe(picked);
 const replaced=addPhotos(next,0,[picked],11).next;
 expect(replaced.spare).toEqual([edited]);
 const swapped=placeSpare(replaced,0,0,11)!;
 expect(swapped.items[11].month).toBe(0);
 expect(swapped.items[11].photo).toBe(edited);
 expect(swapped.spare).toEqual([picked]);
});

test('monthly labels follow their grids through page moves, save and reopen',()=>{
 const board=changePage(fill(templateBoard(annual,'9:16'),[edited,picked]),1,'right');
 const restored=decodeProject(encodeProject({...project,board}),root).board;
 expect(restored.items.filter(p=>p.serif).sort((a,b)=>a.x-b.x).slice(0,3).map(p=>p.text)).toEqual(['2026','Febrero','Enero']);
 expect(localItems(restored,2)[0].photo?.zoom).toBe(edited.zoom);
 expect(restored.layouts).toEqual(board.layouts);
});
