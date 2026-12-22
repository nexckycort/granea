import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {frontalFace} from '../fixtures/face';
import {setPersonRetouch} from '../../src/makeup/person-edit';
import {freshEdit} from '../../src/editor/model';
import {neutralEyes} from '../../src/makeup/eye-tools';

const at=dx=>{
 const line=contour=>contour.map((value,index)=>index%2?value:value*.3+dx);
 return Object.fromEntries(Object.entries(frontalFace).map(([key,value])=>[key,Array.isArray(value[0])?value.map(line):line(value)]));
};
const first=at(0),second=at(.33),third=at(.66);
const states=[];
let hook=0,db={photos:[{id:'a',face:first},{id:'b',face:first}]};
mock.module('react',()=>({useMemo:make=>make(),useState:initial=>{
 const index=hook++;
 if(!(index in states))states[index]=initial;
 return [states[index],value=>{states[index]=value;}];
}}));
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({setDB:fn=>{db=fn(db);}})}));
const {useSelectedPerson}=await import('../../src/makeup/use-selected-person');
const render=()=>{hook=0;return useSelectedPerson(db.photos[0]);};
const eyes={...neutralEyes,brightness:50};

render().select(first);
assert.equal(render().id,undefined);
render().select(second);
assert.deepEqual(render().selected.outline,second.outline);
assert.equal(db.photos[0].face,first);
render().cancel();
assert.equal(render().selected,first);
render().commit(freshEdit());
assert.equal(db.photos[0].face,first);

// Two people retouched in one panel, and a third only looked at.
render().select(second);
const secondId=render().id;
let edit=setPersonRetouch(freshEdit(),secondId,{eyes});
render().select(third);
render().select(first);
render().select({...second});
assert.equal(render().id,secondId);
render().commit(edit);
assert.deepEqual(db.photos[0].face.others.map(person=>person.id),[secondId]);
assert.deepEqual(db.photos[0].face.outline,first.outline);
assert.equal(db.photos[1].face,first);
render().commit(edit);
assert.equal(db.photos[0].face.others.length,1);
// A later cancel keeps what was saved, and picking the person again finds the same settings.
render().cancel();
assert.equal(render().id,undefined);
render().select(second);
assert.equal(render().id,secondId);
