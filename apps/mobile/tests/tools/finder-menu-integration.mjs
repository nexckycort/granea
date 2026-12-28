import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {beginRender,useState} from './hook-state.mjs';

mock.module('react',()=>({useState}));
mock.module('react-native',()=>({ScrollView:'scroll',View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({ChevronUp:'up',ChevronDown:'down',Heart:'heart'}));
mock.module('../../src/components/ui/ui',()=>({Group:'group',ToggleRow:'toggle',Button:'button',Chips:'chips',Control:'control',Segments:'segments',IconButton:'icon',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
const {CameraEffects}=await import('../../src/camera/finder-menu.tsx');
const {defaultCameraPreferences}=await import('../../src/camera/analog-camera.ts');
let prefs=defaultCameraPreferences;
function render(){
 beginRender();
 const nodes=[];
 function visit(node){
  if(Array.isArray(node))return node.forEach(visit);
  if(!node?.props)return;
  if(typeof node.type==='function')return visit(node.type(node.props));
  nodes.push(node);
  visit(node.props.children);
 }
 visit(CameraEffects({prefs,look:{...prefs,seed:50},
  change:patch=>{prefs={...prefs,...patch};}}));
 return nodes;
}
const control=label=>render().find(({props})=>[props.accessibilityLabel,props.label,props.name,props.title].includes(label))?.props;
assert.ok(!render().some(node=>node.type==='segments'));
control('Ojo de pez').onChange(true);
assert.equal(control('Ojo de pez').value,true);
control('Cálido').onPress();
assert.equal(control('Ojo de pez').value,true);
control('Ojo de pez').onChange(false);
assert.equal(control('Ojo de pez').value,false);
assert.equal(prefs.film,'Sol 100');
assert.equal(control('Temperatura'),undefined);
control('Resplandor').onChange(41);
assert.deepEqual([prefs.temperature,prefs.halation],[0,41]);
control('Neón 800').onPress();
assert.equal(control('Resplandor').value,60);
control('Añadir a favoritas · Neón 800').onPress();
control('Grano').onChange(31);
control('Resplandor').onChange(72);
assert.deepEqual([prefs.grain,prefs.halation],[31,72]);
control('Original').onPress();
assert.deepEqual([prefs.temperature,prefs.grain,prefs.halation],[0,31,undefined]);
assert.deepEqual(prefs.favoriteFilms,['Neón 800']);

prefs={...prefs,fish:true,light:{kind:'prism',amount:40},grain:40,halation:42,push:1,film:'Neón 800'};
render().find(node=>node.type==='button'&&node.props.children==='Restablecer valores').props.onPress();
assert.deepEqual([prefs.film,prefs.fish,prefs.light,prefs.grain,prefs.push,prefs.halation],['Original',false,undefined,undefined,undefined,undefined]);
assert.deepEqual(prefs.favoriteFilms,['Neón 800']);
