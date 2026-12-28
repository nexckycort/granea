import {expect,test} from 'bun:test';
import {addStep,applyPhotoRecipe,freshEdit,pastePhotoEdit,type Edit,type Photo,type Recipe} from '../src/editor/model';
import {recoverySnapshot} from '../src/editor/recovery';
import {pasteSelected} from '../src/editor/selective-paste';
import {blank,createLibraryEncoder,decodeLibrary,storedLibrary,type Library} from '../src/library/library-codec';
import {createListText} from '../src/library/list-text';
import {withDerivedFiles} from '../src/library/photo-repair';
import {restorePhotos,takePhotos} from '../src/library/remove-photos';
import {addMask,editMasks,foundArea,newMask} from '../src/masks/mask-model';
import {releasedEncoder} from './tools/released-encoder';

const root='file:///data/user/0/cc.evuo.granea/files/';
const file=(name:string)=>root+'granea-photos/'+name;
const names=['Exposición','Original','Playa 🌊','rota \ud83d aquí','"comillas" \\ \n\u2028','@lut:falsa'];

function random(seed:number){
 let state=seed;
 const next=()=>{state=Math.imul(state^state>>>15,state|1);state^=state+Math.imul(state^state>>>7,state|61);return ((state^state>>>14)>>>0)/2**32;};
 const below=(count:number)=>Math.floor(next()*count);
 return {below,pick:<T,>(items:readonly T[])=>items[below(items.length)]!};
}

/** Every value in the library is frozen, so code that modified a photo in place would throw here. */
function frozen<T>(value:T):T{
 if(typeof value!=='object'||value===null||Object.isFrozen(value))return value;
 Object.freeze(value);
 Object.values(value).forEach(frozen);
 return value;
}

/** Plays edits, undo, imports, deletions, versions and background work on a library, one change per call. */
function session(seed:number,count:number){
 const {below,pick}=random(seed);
 let created=0;
 const lut=(data:string)=>({id:'lut',type:'cube-lut' as const,amount:100,intensity:100,enabled:true,lut:{edge:2,data,domainMin:[0,0,0],domainMax:[1,1,1]}});
 const edits:((edit:Edit)=>Edit)[]=[
  edit=>({...edit,exposure:below(200)-100}),
  edit=>({...edit,exposure:below(200)-100}),
  edit=>({...edit,luminanceCurve:undefined,crop:'3:2'}),
  edit=>({...edit,layers:[{id:'g',type:'grain',amount:below(100),intensity:100,enabled:true}]}),
  edit=>({...edit,layers:[lut('table '+below(4))]} as Edit),
  edit=>editMasks(edit,masks=>addMask(masks,newMask('m'+below(9),foundArea('Sujeto',file('masks/m'+below(3)+'.png'))))),
  edit=>({...edit,composition:{kind:'half-frame',source:{uri:file('other.jpg'),preview:file('other-p.jpg'),width:3,height:2}}} as Edit),
  edit=>({...freshEdit(),points:edit.points,exposure:edit.exposure}),
 ];
 const shot=():Photo=>{
  const id='p'+created++,uri=file(id+'.jpg'),edit=freshEdit();
  return {id,uri,preview:file(id+'-p.jpg'),name:pick(names),width:4000,height:3000,created,favorite:false,edit,history:[{name:'Original',edit,time:created}],
   ...(below(3)?{thumb:file(id+'-t.jpg'),takenAt:pick([undefined,null,7])}:{}),
   ...(below(4)?{}:{depth:{map:file('depth/'+id+'.png'),source:uri,focus:.4}})};
 };
 let library:Library={...blank,photos:Array.from({length:count},shot),albums:[{id:'a',name:'Montaña'}]};
 let removed:ReturnType<typeof takePhotos>=[];
 const change=(update:(photo:Photo)=>Photo)=>{
  const target=pick(library.photos);
  return {...library,photos:library.photos.map(photo=>photo===target?update(photo):photo)};
 };
 const step=(photo:Photo)=>addStep(photo,pick(edits)(photo.edit),pick(names));
 const recipe=():Recipe=>({id:'r'+created++,name:pick(names),description:'',edit:pick(edits)(freshEdit()),strength:pick([undefined,50])});
 const changes:(()=>Library)[]=[
  ()=>change(step),()=>change(step),()=>change(step),
  // A slider saves the photo on screen again and again without a commit.
  ()=>{const base=pick(library.photos);return recoverySnapshot(library,{base,edit:pick(edits)(base.edit)});},
  ()=>change(photo=>photo.history.length>1?{...photo,edit:photo.history.at(-2)!.edit,history:photo.history.slice(0,-1)}:photo),
  ()=>change(photo=>({...photo,favorite:!photo.favorite})),
  ()=>change(photo=>({...photo,albumId:pick(['a',undefined])})),
  ()=>({...library,photos:[shot(),...library.photos]}),
  ()=>({...library,photos:[...Array.from({length:below(50)},shot),...library.photos]}),
  ()=>{const source=pick(library.photos),at=library.photos.indexOf(source);return {...library,photos:library.photos.toSpliced(at,0,{...source,id:'v'+created++})};},
  ()=>{const ids=new Set(Array.from({length:1+below(12)},()=>pick(library.photos).id));removed=takePhotos(library.photos,ids);return ids.size<library.photos.length?{...library,photos:library.photos.filter(photo=>!ids.has(photo.id))}:library;},
  ()=>({...library,photos:restorePhotos(library.photos,removed)}),
  ()=>({...library,photos:library.photos.map(photo=>photo.takenAt===undefined&&below(2)?{...photo,takenAt:below(9)}:photo)}),
  ()=>({...library,photos:withDerivedFiles(library.photos,pick(library.photos),{preview:file('n'+created+'.jpg'),thumb:file('n'+created+'t.jpg')})}),
  ()=>({...library,photos:library.photos.toReversed()}),
  ()=>({...library,recipes:[...library.recipes.slice(-3),recipe()]}),
  ()=>change(photo=>library.recipes.length?applyPhotoRecipe(photo,pick(library.recipes)):photo),
  ()=>change(photo=>pastePhotoEdit(photo,pick(library.photos).edit)),
  ()=>change(photo=>pasteSelected(photo,pick(library.photos).edit,['Luz','Capas de efectos'])),
  ()=>({...library,settings:{...library.settings,quality:below(100)}}),
 ];
 return ()=>library=frozen(pick(changes)());
}

for(const [title,limit] of [['with room for every photo',undefined],['with room for some photos',40_000],['with no room',0]] as const)
 test('every save writes what the released encoder wrote, '+title,()=>{
  for(let seed=1;seed<=4;seed++){
   const encode=createLibraryEncoder(limit),next=session(seed*7919,seed*15);
   for(let save=0;save<100;save++){
    const library=next(),text=encode(library);
    // Not `toBe`, which would print both libraries.
    if(text!==releasedEncoder(library))throw new Error(`seed ${seed}, save ${save}`);
   }
  }
 },30_000);

test('two libraries in turn, an empty one and a decoded one are written as before',()=>{
 const encode=createLibraryEncoder(),first=session(11,40),second=session(12,70);
 for(let turn=0;turn<20;turn++){
  for(const library of [first(),second(),blank])expect(encode(library)===releasedEncoder(library)).toBe(true);
 }
 const {library}=decodeLibrary(encode(first()),root);
 expect(encode(library)===releasedEncoder(library)).toBe(true);
 // Extra keys, their order and missing values are those of the object.
 const {photos,...rest}=library,odd={extra:undefined,photos,'10':1,...rest} as unknown as Library;
 expect(encode(odd)===JSON.stringify(storedLibrary(odd))).toBe(true);
});

type Item={id:number;own?:true};
function counted(limit?:number){
 const text=createListText<Item>(limit);
 return (items:Item[])=>{
  let converted=0;
  expect(text(items,value=>{converted++;return {value,reusable:!value.own};}).join(',')).toBe(JSON.stringify(items));
  return converted;
 };
}
const list=(count:number,from=0):Item[]=>Array.from({length:count},(_,id)=>({id:from+id}));

test('a save converts only the photos near a change',()=>{
 const convert=counted();
 let items=list(5000);
 expect(convert(items)).toBe(5000);
 expect(convert(items)).toBe(0);
 expect(convert([...items])).toBe(0);
 items=items.with(2500,{id:-1});
 expect(convert(items)).toBeLessThanOrEqual(32);
 items=items.toSpliced(1000,1);
 expect(convert(items)).toBeLessThanOrEqual(32);
 // Imports one by one share their text instead of leaving a run each.
 let total=0;
 for(let id=1;id<=320;id++){items=[{id:-id},...items];total+=convert(items);}
 expect(total).toBeLessThanOrEqual(320*32);
 expect(convert([...list(3,9000),...items,...list(3,9100)])).toBeLessThanOrEqual(3+32+3);
});

test('text is not kept beyond the limit, nor for items that depend on others',()=>{
 const items=list(320),size=JSON.stringify(items).length;
 const half=counted(size/2);
 half(items);
 const again=half(items);
 expect(again).toBeGreaterThanOrEqual(160);
 expect(again).toBeLessThan(230);
 expect(half(items)).toBe(again);
 const mixed=items.with(100,{id:100,own:true}),convert=counted();
 convert(mixed);
 expect(convert(mixed)).toBe(1);
 // Items that left the list are forgotten.
 convert([]);
 convert(items.slice(0,32));
 expect(convert(items)).toBe(288);
});

test('changing a saved photo in place fails instead of losing the change',()=>{
 const edit={...freshEdit(),layers:[{id:'g',type:'grain' as const,amount:1,intensity:100,enabled:true}]};
 const photo:Photo={id:'a',uri:file('a.jpg'),preview:file('a-p.jpg'),name:'a',width:3,height:2,created:1,favorite:false,edit,history:[{name:'Original',edit:freshEdit(),time:1}]};
 const encode=createLibraryEncoder(),library:Library={...blank,photos:[photo]},saved=encode(library);
 for(const change of [
  ()=>{photo.favorite=true;},
  ()=>{photo.edit.exposure=5;},
  ()=>{photo.edit.curves.RGB[2]=.9;},
  ()=>{photo.edit.hsl.Rojo.fill(9);},
  ()=>{photo.edit.layers![0]!.amount=50;},
  ()=>{delete photo.edit.layers;},
  ()=>{photo.history.push({name:'x',edit,time:2});},
  ()=>{photo.history[0]!.edit.crop='1:1';},
 ])expect(change).toThrow(TypeError);
 expect(encode(library)).toBe(saved);
 // The list of photos and the photos that are written every time keep working as before.
 expect(Object.isFrozen(library.photos)).toBe(false);
});
