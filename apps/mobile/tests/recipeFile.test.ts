import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyPhotoRecipe,freshEdit,scaleRecipe,type Photo,type Recipe} from '../src/model';
import {decodeRecipe,portableRecipe} from '../src/recipeFile';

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
 assert.throws(()=>decodeRecipe('{"format":"granea-preset","version":999}'));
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
