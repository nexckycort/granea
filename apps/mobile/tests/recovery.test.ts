import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {createRecovery} from '../src/editor/recovery';
import {freshEdit,type Photo} from '../src/editor/model';
import {blank,encodeLibrary,decodeLibrary} from '../src/library/library-codec';

const edit=freshEdit();
const photo:Photo={id:'p',uri:'file:///docs/granea-photos/p.jpg',preview:'file:///docs/granea-photos/p-preview.jpg',width:400,height:300,name:'P',created:1,favorite:false,edit,history:[{name:'Original',edit,time:1}]};
const db={...blank,photos:[photo]};
const changed={...edit,exposure:33};

test('a checkpoint saves only the draft while cancellation leaves the live history unchanged',()=>{
 const state=createRecovery();
 const clear=state.register(photo,changed);
 const updated={...db,photos:[{...photo,favorite:true,thumb:'grid'}]};
 const saved=state.snapshot(updated);
 assert.equal(saved.photos[0].edit.exposure,33);
 assert.equal(saved.photos[0].favorite,true);
 assert.equal(saved.photos[0].thumb,'grid');
 assert.equal(saved.photos[0].history.at(-1)?.name,'Edición recuperada');
 assert.equal(state.snapshot(updated).photos[0].history.length,2);
 assert.equal(updated.photos[0].history.length,1);
 assert.equal(updated.photos[0].edit.exposure,0);
 clear();
 assert.equal(state.snapshot(updated),updated);
});

test('a deleted, replaced or independently edited photo never receives a stale draft',()=>{
 const state=createRecovery();
 state.register(photo,changed);
 assert.equal(state.snapshot(blank),blank);
 for(const delta of [{uri:'new'},{id:'other'},{history:[...photo.history]},{edit:{...edit,grain:25}}]){
  const updated={...db,photos:[{...photo,...delta}]};
  assert.equal(state.snapshot(updated),updated);
 }
});

test('cleanup cannot remove a newer draft and neutral changes create no step',()=>{
 const state=createRecovery();
 const clear=state.register(photo,{...edit});
 assert.equal(state.snapshot(db),db);
 state.register(photo,changed);
 clear();
 assert.equal(state.snapshot(db).photos[0].edit.exposure,33);
});

test('a background checkpoint survives a cold start through the real library codec',()=>{
 const state=createRecovery();
 state.register(photo,changed);
 const restored=decodeLibrary(encodeLibrary(state.snapshot(db)),'file:///docs/');
 assert.equal(restored.dropped,0);
 const saved=restored.library.photos[0];
 assert.equal(saved.history.length,2);
 assert.equal(saved.edit.exposure,33);
 assert.equal(saved.history[0].edit.exposure,0);
 assert.equal(saved.uri,photo.uri);
});
