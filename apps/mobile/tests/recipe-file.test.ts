import {newMask} from '../src/masks/mask-model';
import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {applyPhotoRecipe,freshEdit,pastePhotoEdit,scaleRecipe,type Photo,type Recipe} from '../src/editor/model';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';

const recipe:Recipe={
 id:'local',name:'Warm portrait',description:'Personal preset',category:'Portraits',favorite:true,
 edit:{...freshEdit(),exposure:25,curves:{...freshEdit().curves,RGB:[0,.3,.6,.8,1]},
  layers:[{id:'bloom',type:'bloom',amount:35,intensity:80,enabled:true,radius:30,threshold:60}]},
};

test('portable presets round-trip layers and contain no local image references',()=>{
 const raw=portableRecipe({...recipe,image:'file:///sample.jpg'});
 assert.ok(!raw.includes('file:///'));
 const decoded=decodeRecipe(raw);
 assert.equal(decoded.name,recipe.name);
 assert.equal(decoded.category,recipe.category);
 assert.deepEqual(decoded.edit.layers,recipe.edit.layers);
 assert.deepEqual(decoded.edit.curves,recipe.edit.curves);
 assert.throws(()=>decodeRecipe(JSON.stringify({...JSON.parse(raw),version:999})));
});

test('preset strength scales the base adjustments and layers, preserving photo geometry',()=>{
 const edit={...freshEdit(),crop:'1:1',rotation:90};
 const photo:Photo={id:'photo',uri:'original.jpg',preview:'preview.jpg',name:'Photo',width:8,height:6,
  created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
 const applied=applyPhotoRecipe(photo,{...recipe,strength:50});
 assert.equal(applied.edit.exposure,12.5);
 assert.equal(applied.edit.layers?.[0].intensity,40);
 assert.equal(applied.edit.curves.RGB[2],.55);
 assert.equal(applied.edit.crop,'1:1');
 assert.equal(applied.edit.rotation,90);
 assert.equal(applyPhotoRecipe(photo,{...recipe,strength:0}),photo);
 assert.deepEqual(scaleRecipe(recipe.edit,100),recipe.edit);
});

test('pasting an edit copies the look and keeps the target photo geometry and mask',()=>{
 const masks=[{...newMask('m',{kind:'Radial',x:.2,y:.3,radius:.4}),exposure:10}];
 const edit={...freshEdit(),crop:'4:5',rotation:180,flip:true,masks};
 const photo:Photo={id:'target',uri:'original.jpg',preview:'preview.jpg',name:'Target',width:8,height:6,
  created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
 const copied={...recipe.edit,crop:'16:9',rotation:90,straighten:12,masks:[newMask('other',{kind:'Radial',x:0,y:0,radius:.2})]};
 const pasted=pastePhotoEdit(photo,copied);
 assert.equal(pasted.edit.exposure,25);
 assert.deepEqual(pasted.edit.layers,recipe.edit.layers);
 assert.equal(pasted.edit.crop,'4:5');
 assert.equal(pasted.edit.rotation,180);
 assert.equal(pasted.edit.straighten,0);
 assert.equal(pasted.edit.flip,true);
 assert.deepEqual(pasted.edit.masks,masks);
 assert.equal(pasted.history.at(-1)?.name,'Pegar edición');
 assert.equal(pastePhotoEdit(pasted,copied),pasted);
});
