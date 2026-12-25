import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit} from '../../src/editor/model';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
let print;
mock.module('react',()=>({useState:()=>[print,value=>{print=value;}]}));
mock.module('expo-file-system',()=>({File:class{}}));
mock.module('../../src/camera/analog-camera-screen',()=>({AnalogCameraScreen:'analog'}));
mock.module('../../src/camera/develop-print',()=>({DevelopPrint:'print'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
let db={photos:[],albums:[]};
let opened;
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({
 setDB:update=>{db=update(db);},importBlocked:()=>false,
})}));
mock.module('../../src/editor/editing-provider',()=>({useEditing:()=>({
 openPhoto:(...args)=>{opened=args;},
})}));
mock.module('../../src/library/storage',()=>({importOne:async asset=>({
 ...asset,id:asset.uri,preview:asset.uri+'.jpg',created:1000,edit:freshEdit(),history:[],
})}));
const {CameraScreen}=await import('../../src/camera/camera-screen.tsx');
const capture=CameraScreen({back:()=>assert.fail('capture must keep the camera open')}).props.children[0].props.onCapture;
const look={profile:'field',exposure:0,temperature:0,dateStamp:true};
const asset=uri=>({uri,width:800,height:600});
const roll={id:'test',size:24,used:0};
assert.equal(await capture(['a','b','c'].map(asset),look,{roll,drive:'Ráfaga ×3'}),3);
assert.deepEqual(opened,['a',undefined]);
assert.ok(db.photos.every(photo=>photo.albumId===roll.id&&photo.edit.stamp));
assert.equal(await capture(['d','e'].map(asset),look,{roll,drive:'Movimiento ×2'}),2);
assert.equal(db.albums.length,1);
assert.equal(db.photos[0].edit.composition.source.uri,'e');
assert.deepEqual(opened,['d','Composición']);
opened=undefined;
await capture([asset('f')],{...look,profile:'instant'},{});
assert.equal(opened,undefined);
CameraScreen({back:()=>assert.fail('capture must keep the camera open')}).props.children[1].props.done();
assert.deepEqual(opened,['f']);
assert.equal(db.photos.length,6);
assert.equal(await capture(['g','h'].map(asset),look,{roll,drive:'Medio fotograma ×2'}),2);
assert.equal(db.photos[0].edit.composition.kind,'half-frame');
assert.equal(db.photos[0].edit.composition.source.uri,'h');
assert.deepEqual(opened,['g','Composición']);
// Each photo gets the light where it was found in it. A photo that cannot be read keeps the fixed place.
const light={kind:'prism',amount:40,variant:1};
mock.module('../../src/camera/capture-light',()=>({placeLight:async(photo,_look,value)=>{
 if(photo.id==='broken')throw new Error('cannot decode');
 return {...value,x:photo.id==='i'?.2:.7,y:.5};
}}));
await capture(['i','j','broken'].map(asset),{...look,light},{drive:'Ráfaga ×3'});
assert.deepEqual(db.photos.slice(0,3).map(photo=>photo.cameraLook.light.x),[.2,.7,undefined]);
assert.deepEqual(db.photos.slice(0,3).map(photo=>photo.edit.layers[0].x),[.2,.7,undefined]);
await capture(['k','l'].map(asset),{...look,light},{drive:'Medio fotograma ×2'});
assert.equal(db.photos[0].edit.layers[0].type,'light-prism');
assert.equal(db.photos[0].edit.layers[0].x,undefined);
