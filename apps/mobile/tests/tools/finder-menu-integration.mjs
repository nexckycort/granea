import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {beginRender,useState} from './hook-state.mjs';

mock.module('react',()=>({useState}));
mock.module('react-native',()=>({ScrollView:'scroll',View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({ChevronUp:'up',ChevronDown:'down',Heart:'heart'}));
mock.module('../../src/components/ui/ui',()=>({Chips:'chips',Control:'control',Segments:'segments',IconButton:'icon',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
const {FilmSettings}=await import('../../src/camera/finder-menu.tsx');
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
 visit(FilmSettings({prefs,look:{...prefs,seed:50},
  change:patch=>{prefs={...prefs,...patch};}}));
 return nodes;
}
const control=label=>render().find(({props})=>[props.accessibilityLabel,props.label,props.name].includes(label))?.props;
const select=type=>render().find(node=>node.type===type).props;
assert.equal(control('Halación'),undefined);
control('Neón 800').onPress();
control('Añadir a favoritas · Neón 800').onPress();
control('Grano').onChange(31);
control('Halación').onChange(72);
assert.deepEqual([prefs.grain,prefs.halation],[31,72]);
select('segments').onChange('Kits');
control('Retrato · Piel 400').onPress();
assert.deepEqual([prefs.profile,prefs.film,prefs.grain,prefs.halation],['field','Piel 400',undefined,undefined]);
assert.deepEqual(prefs.favoriteFilms,['Neón 800']);
