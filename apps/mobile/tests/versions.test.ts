import {test,expect} from 'bun:test';
import {addStep,freshEdit,type Photo} from '../src/editor/model';
import {applyBatch,negative,retouchedVersion,version} from '../src/editor/versions';
import {blank,decodeLibrary,encodeLibrary,referencedFiles} from '../src/library/library-codec';
import {layerLimit} from '../src/layers/layers';

const edit=freshEdit();
const original:Photo={id:'p',name:'A',created:1,favorite:false,uri:'file:///docs/granea-photos/a.jpg',preview:'file:///docs/granea-photos/b.jpg',width:500,height:300,edit,history:[{name:'Original',edit,time:1}]};

test('removing the original leaves the independent version and shared files intact',()=>{
 const copy=addStep(version(original,'  B '),{...edit,contrast:20},'Contraste');
 expect(copy.id).not.toBe(original.id);
 expect(original.history).toHaveLength(1);
 const db=decodeLibrary(encodeLibrary({...blank,photos:[original,copy]}),'file:///docs/').library;
 expect(db.photos.map(p=>p.name)).toEqual(['A','B']);
 expect(db.photos.map(p=>p.edit.contrast)).toEqual([0,20]);
 expect(referencedFiles({...db,photos:db.photos.slice(1)})).toEqual(referencedFiles(db));
});
test('late batch results never replace newer edits or resurrect deleted photos',()=>{
 const changed={...original,edit:{...edit,contrast:50}};
 const results=new Map([[original,{...edit,exposure:25}]]);
 expect(applyBatch([],results)).toEqual([]);
 expect(applyBatch([changed],results)[0]).toBe(changed);
 expect(applyBatch([original],results)[0].history.at(-1)?.edit.exposure).toBe(25);
});
test('negative can be disabled as a layer and never displaces existing layers',()=>{
 const next=negative(edit);
 expect(next?.layers?.at(-1)?.type).toBe('invert');
 expect(negative({...edit,layers:Array.from({length:layerLimit},(_,i)=>({id:String(i),type:'invert',amount:100,intensity:100,enabled:true}))})).toBeNull();
});
test('retouch keeps the new pixels and reapplies crop and adjustments once',()=>{
 const source=addStep(original,{...edit,crop:'4:5',contrast:40},'Color');
 const copy=retouchedVersion(source,{...original,id:'new',uri:'file:///docs/granea-photos/new.png'});
 expect(copy.uri).not.toBe(source.uri);
 expect(copy.edit).toEqual(source.edit);
 expect(copy.history[0].edit).toEqual(edit);
 expect(source.history.at(-1)?.name).toBe('Color');
});
test('RAW redevelopment reapplies the crop and colour to a separate development',()=>{
 const source=addStep(original,{...edit,crop:'1:1',contrast:25},'Color');
 const copy=retouchedVersion(source,{...original,id:'raw-copy',uri:'file:///docs/granea-photos/raw-copy.jpg'},'Revelado RAW');
 expect(copy.edit).toEqual(source.edit);
 expect(copy.history.at(-1)?.name).toBe('Revelado RAW');
 expect(copy.history[0].edit).toEqual(edit);
 expect(source.history.at(-1)?.name).toBe('Color');
});
