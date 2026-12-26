import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {blank,contentKey,encodeLibrary,libraryVersion,mapEdit,storedLibrary,storedPath,type Library} from '../src/library/library-codec';
import {mapDepth} from '../src/lens/depth';
import {freshEdit,type Edit,type Photo} from '../src/editor/model';

const root='file:///data/user/0/cc.evuo.granea/files/';
const file=(name:string)=>root+'granea-photos/'+name;
const table=(seed:number)=>Array.from({length:64},(_,index)=>String.fromCharCode(65+(index*seed)%26)).join('');

/** The encoder as it was released, which copied every edit and every step on each save. */
function releasedEncoder(library:Library){
 const luts:Record<string,string>={};
 const references=new Map<string,string>();
 const lut=(data:string)=>{
  const existing=references.get(data);
  if(existing!==undefined)return existing;
  let key=contentKey(data);
  while(luts[key]!==undefined&&luts[key]!==data)key+='_';
  luts[key]=data;
  const reference='@lut:'+key;
  references.set(data,reference);
  return reference;
 };
 const edit=(value:Edit)=>mapEdit(value,storedPath,lut);
 const photos=library.photos.map(photo=>({
  ...photo,uri:storedPath(photo.uri),preview:storedPath(photo.preview),...(photo.thumb?{thumb:storedPath(photo.thumb)}:{}),edit:edit(photo.edit),
  depth:photo.depth&&mapDepth(photo.depth,storedPath),
  history:photo.history.map(step=>({...step,edit:edit(step.edit)})),
 }));
 const recipes=library.recipes.map(recipe=>({
  ...recipe,edit:edit(recipe.edit),...(recipe.image?{image:storedPath(recipe.image)}:{}),
 }));
 return JSON.stringify({version:libraryVersion,...library,photos,recipes,luts});
}

function photo(id:string,edit:Edit,history=[{name:'Original',edit:freshEdit(),time:1},{name:'Paso',edit,time:2}]):Photo{
 return {id,uri:file(id+'.jpg'),preview:file(id+'-preview.jpg'),name:id,width:4000,height:3000,created:1,favorite:false,edit,history};
}
const lutLayer=(data:string)=>({id:'l',type:'cube-lut' as const,amount:100,intensity:100,enabled:true,lut:{edge:2,data,domainMin:[0,0,0],domainMax:[1,1,1]}});
const withLut=(data:string,exposure=0)=>({...freshEdit(),exposure,layers:[lutLayer(data)]}) as Edit;

function mixedLibrary():Library{
 const plain={...freshEdit(),exposure:12};
 const lut=withLut(table(3));
 const masked={...freshEdit(),masks:[
  {id:'m1',enabled:true,invert:false,area:{kind:'subject',raster:file('masks/m1.sdf'),strokes:[]}},
  {id:'m2',enabled:true,invert:false,area:{kind:'radial',x:.5,y:.5}},
 ]} as unknown as Edit;
 const composed={...freshEdit(),composition:{kind:'half-frame',source:{uri:file('other.jpg'),preview:file('other-preview.jpg'),width:10,height:10}}} as unknown as Edit;
 const emptyLists={...freshEdit(),layers:[],masks:[]} as Edit;
 return {...blank,onboarded:true,
  albums:[{id:'al',name:'Viaje'}],
  photos:[
   photo('plain',plain),
   {...photo('lut',lut,[
    {name:'Original',edit:freshEdit(),time:1},
    {name:'LUT',edit:withLut(table(3),5),time:2},
    {name:'Sin tabla',edit:plain,time:3},
    {name:'Otra',edit:withLut(table(7)),time:4},
    {name:'Actual',edit:lut,time:5},
   ]),thumb:file('lut-thumb.jpg'),depth:{map:file('lut-depth.png'),source:file('lut.jpg'),focus:.4}} as Photo,
   photo('masked',masked),
   photo('composed',composed),
   photo('empty',emptyLists,[]),
  ],
  recipes:[
   {id:'r1',name:'Mía',description:'',edit:plain,image:file('plain-preview.jpg')},
   {id:'r2',name:'Con tabla',description:'',edit:withLut(table(7))},
  ],
 };
}

test('the saved text is the one the released encoder wrote, save after save',()=>{
 const library=mixedLibrary();
 const expected=releasedEncoder(library);
 assert.equal(encodeLibrary(library),expected);
 assert.equal(encodeLibrary(library),expected);
 // The next save after one more step, with the rest of the library untouched.
 const edit=withLut(table(11),3);
 const next={...library,photos:library.photos.map(item=>item.id==='plain'?{...item,edit,history:[...item.history,{name:'Nuevo',edit,time:9}]}:item)};
 assert.equal(encodeLibrary(next),releasedEncoder(next));
 assert.ok(!encodeLibrary(next).includes(root));
});

test('tables with the same fingerprint keep the names the released encoder gave them',()=>{
 const library:Library={...blank,photos:[photo('a',withLut('AAAA')),photo('b',withLut('BBBB')),photo('c',withLut('AAAA'))]};
 const hash=()=>'same';
 assert.deepEqual(Object.entries(storedLibrary(library,hash).luts),[['same','AAAA'],['same_','BBBB']]);
 assert.deepEqual(Object.entries(storedLibrary(library,hash).luts),[['same','AAAA'],['same_','BBBB']]);
 assert.equal(encodeLibrary(library),releasedEncoder(library));
});

test('saving copies only the edits and steps that name a file or a table',()=>{
 const library=mixedLibrary();
 const before=JSON.stringify(library);
 const stored=storedLibrary(library);
 const [plain,lut]=library.photos,[storedPlain,storedLut]=stored.photos;
 assert.equal(storedPlain?.edit,plain?.edit);
 assert.equal(storedPlain?.history,plain?.history);
 assert.equal(stored.photos[4]?.history,library.photos[4]?.history);
 assert.equal(stored.recipes[0]?.edit,library.recipes[0]?.edit);
 // Steps without a table are shared, and the step that holds the edit of the photo is converted once.
 assert.notEqual(storedLut?.history,lut?.history);
 assert.equal(storedLut?.history[0],lut?.history[0]);
 assert.equal(storedLut?.history[2],lut?.history[2]);
 assert.equal(storedLut?.history[4]?.edit,storedLut?.edit);
 assert.notEqual(storedLut?.edit,lut?.edit);
 assert.equal(JSON.stringify(library),before);
});

test('a table is read once, not on every save',()=>{
 const library=mixedLibrary();
 let reads=0;
 const hash=(data:string)=>{reads++;return contentKey(data);};
 const first=JSON.stringify(storedLibrary(library,hash));
 assert.ok(reads>0);
 reads=0;
 assert.equal(JSON.stringify(storedLibrary(library,hash)),first);
 assert.equal(reads,0);
 // A new table is read, and one whose data was replaced is read again.
 const added={...library,photos:[...library.photos,photo('new',withLut(table(5)))]};
 assert.equal(JSON.stringify(storedLibrary(added,hash)),releasedEncoder(added));
 assert.equal(reads,1);
 const layer=lutLayer(table(13));
 const mutable:Library={...blank,photos:[photo('m',{...freshEdit(),layers:[layer]} as Edit,[])]};
 storedLibrary(mutable,hash);
 layer.lut.data=table(17);
 reads=0;
 assert.equal(JSON.stringify(storedLibrary(mutable,hash)),releasedEncoder(mutable));
 assert.equal(reads,1);
});
