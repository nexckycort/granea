import {expect,test} from 'bun:test';
import {isDeepStrictEqual} from 'node:util';
import {decodeEdit} from '../src/editor/edit-codec';
import {bands,freshEdit,presets,recipeNumericKeys} from '../src/editor/model';
import {decodeLibrary,libraryVersion,mapEdit,resolvePath} from '../src/library/library-codec';
import {releasedDecodeEdit} from './tools/released-edit-decoder';

const root='file:///data/user/0/cc.evuo.granea/files/';

function random(seed:number){
 let state=seed;
 const next=()=>{state=Math.imul(state^state>>>15,state|1);state^=state+Math.imul(state^state>>>7,state|61);return ((state^state>>>14)>>>0)/2**32;};
 const below=(count:number)=>Math.floor(next()*count);
 return {below,pick:<T,>(items:readonly T[])=>items[below(items.length)]!};
}

/** Damage that a file can hold. -0, 1e999 and nested values survive `JSON.parse`. */
const damaged:unknown[]=[null,true,'','12',[],{},[1,2,3],-0,0,1,.5,-1,-1e-9,1.001,45.5,100,-100,100.001,-100.001,1e300,Infinity,-Infinity,{length:5}];

/** A saved edit with some fields valid, some damaged and some missing. */
function savedEdit(seed:number,damage:number):unknown{
 const {below,pick}=random(seed);
 const bad=()=>below(100)<damage;
 const or=(value:unknown)=>bad()?pick(damaged):value;
 const list=(count:number,value:()=>unknown)=>{const items=Array.from({length:count},()=>or(value()));if(bad())items.pop();if(bad())items.push(0);return items;};
 const amount=()=>below(201)-100,share=()=>below(1001)/1000;
 const lens={aperture:2,blades:9,roundness:100,catEye:20,swirl:0,glow:0,rim:or(0),focus:or({x:.5,y:share()})};
 const makeup={strength:or(70),look:'natural',lips:{color:or('#c77a72'),amount:or(45)}};
 const eyes={color:'#C89345',lens:or(20),brightness:or(0)};
 const shape={x:or(share()),y:share(),radius:or(.4)};
 const optional:Record<string,()=>unknown>={
  luminanceCurve:()=>list(5,share),points:()=>list(2,()=>({x:share(),y:or(.5),radius:.2,exposure:amount()})),
  masks:()=>list(2,()=>({id:or('m'+below(3)),area:or({kind:'Radial',...shape}),exposure:or(amount())})).concat({id:'s',area:{kind:'Sujeto',raster:or('granea-photos/masks/a.png'),strokes:[{path:list(4,share),size:.1}]}}),
  mask:()=>({type:'Radial',...shape,exposure:amount()}),
  layers:()=>list(2,()=>({id:or('l'+below(3)),type:or(pick(['grain','film-stock','light-prism','layer-curves','film-135'])),amount:or(amount()),intensity:or(50),enabled:true,film:'granea-gold',label:'x'})),
  develop:()=>({amount:or(80),texture:or(amount()),hsl:list(24,amount),balance:list(3,share),noise:or({luminance:3})}),
  cleanup:()=>({dehaze:or(amount()),noise:or(0)}),lens:()=>lens,makeup:()=>makeup,eyes:()=>eyes,
  stamp:()=>({text:or('hola'),date:or('2026-01-02'),position:'Top left'}),people:()=>list(2,()=>({id:'p'+below(3),makeup:or(makeup),eyes:or(eyes)})),
  composition:()=>({kind:or('half-frame'),source:or({uri:root+'granea-photos/o.jpg',preview:'granea-photos/o-p.jpg',width:or(3),height:2}),first:or({x:0}),opacity:or(50)}),
 };
 const fields:[string,unknown][]=[
  ['filter',pick(presets).id],['intensity',share()*100],...recipeNumericKeys.map(key=>[key,amount()] as [string,unknown]),
  ['curves',{B:list(5,share),RGB:list(5,share),R:list(5,share),G:list(5,share),extra:1}],
  ['hsl',Object.fromEntries(bands.toReversed().map(band=>[band,list(3,amount)]))],
  ['crop',pick(['Libre','3:2','1.91:1','1:','x'])],['rotation',pick([0,90,180,270,-90,45,1000])],['flip',true],['straighten',amount()/2],['perspective',amount()],
  ...Object.keys(optional).filter(()=>below(5)===0).map(key=>[key,optional[key]!()] as [string,unknown]),
 ];
 return or(Object.fromEntries(fields.filter(()=>!bad()).map(([key,value])=>[key,or(value)])));
}

const same=(a:unknown,b:unknown)=>isDeepStrictEqual(a,b)&&JSON.stringify(a)===JSON.stringify(b);
/** The text of a file, with the infinite numbers and the -0 that `JSON.stringify` cannot write. */
const fileText=(value:unknown)=>JSON.stringify(value,(_key,item:unknown)=>item===Infinity?'+inf':item===-Infinity?'-inf':Object.is(item,-0)?'-0':item)
 .replaceAll('"+inf"','1e999').replaceAll('"-inf"','-1e999').replaceAll('"-0"','-0');

test('edits decode to what the released decoder read, whether valid or damaged',()=>{
 for(const damage of [0,2,15,50]){
  for(let seed=1;seed<=4000;seed++){
   const value:unknown=JSON.parse(fileText(savedEdit(seed*31+damage,damage))),before=JSON.stringify(value);
   const decoded=decodeEdit(value);
   if(!same(decoded,releasedDecodeEdit(value)))throw new Error(`damage ${damage}, seed ${seed}: ${before}`);
   if(JSON.stringify(value)!==before)throw new Error(`damage ${damage}, seed ${seed}: the input changed`);
  }
 }
 for(const value of [...damaged,undefined,freshEdit()])expect(same(decodeEdit(value),releasedDecodeEdit(value))).toBe(true);
});

test('the fields of an empty edit are those of a fresh one, in the same order',()=>{
 expect(JSON.stringify(decodeEdit({}))).toBe(JSON.stringify(freshEdit()));
 expect(decodeEdit({})?.curves.R).not.toBe(decodeEdit({})?.curves.R);
});

test('files named by the edits of a library move to the current folder, in every version',()=>{
 const edits=Array.from({length:600},(_,seed)=>savedEdit(seed+1,2)).filter(edit=>edit!==null&&typeof edit==='object'&&!Array.isArray(edit));
 for(const version of [undefined,1,11,13,libraryVersion]){
  const photo={id:'a',uri:'granea-photos/a.jpg',preview:'granea-photos/a-p.jpg',width:3,height:2,edit:edits[0],history:edits.slice(0,79).map(edit=>({name:'x',edit,time:1}))};
  const photos=edits.map((edit,index)=>({...photo,id:'p'+index,edit,history:index?[{name:'x',edit,time:1}]:photo.history}));
  const {library}=decodeLibrary(fileText({version,photos}),root);
  expect(library.photos.length).toBe(edits.length);
  const expected=(JSON.parse(fileText(edits)) as unknown[]).map(edit=>mapEdit(releasedDecodeEdit(edit)!,uri=>resolvePath(uri,root),data=>data));
  for(const [index,{edit,history}] of library.photos.entries()){
   expect(same(edit,expected[index])).toBe(true);
   if(index)expect(same(history[0]?.edit,expected[index])).toBe(true);
  }
 }
});
