import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {beginRender,useState} from './hook-state.mjs';
mock.module('expo-linear-gradient',()=>({LinearGradient:'gradient'}));

mock.module('react',()=>({useState}));
mock.module('react-native',()=>({useWindowDimensions:()=>({width:390,height:844}),ScrollView:'scroll',View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({ChevronUp:'up',ChevronDown:'down',Heart:'heart',Ban:'ban',Check:'check',X:'x',Sparkles:'stars',RotateCcw:'reset',SlidersHorizontal:'edit'}));
mock.module('../../src/components/ui/ui',()=>({Title:'title',Group:'group',ToggleRow:'toggle',Button:'button',Chips:'chips',Control:'control',Segments:'segments',IconButton:'icon',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
const {FilmTones}=await import('../../src/camera/finder-menu.tsx');
const {defaultCameraPreferences}=await import('../../src/camera/analog-camera.ts');
let prefs=defaultCameraPreferences;
function render(content){
 beginRender();
 const nodes=[];
 function visit(node){
  if(Array.isArray(node))return node.forEach(visit);
  if(!node?.props)return;
  if(typeof node.type==='function')return visit(node.type(node.props));
  nodes.push(node);
  visit(node.props.children);
 }
 visit(content??FilmTones({prefs,
  change:patch=>{prefs={...prefs,...patch};}}));
 return nodes;
}
const control=label=>render().find(({props})=>[props.accessibilityLabel,props.label,props.name,props.title].includes(label))?.props;
assert.ok(!render().some(node=>node.type==='segments'));
control('Cálido').onPress();
assert.equal(prefs.film,'Sol 100');
assert.equal(control('Temperatura'),undefined);
control('Neón 800').onPress();
control('Añadir a favoritas · Neón 800').onPress();
control('Original').onPress();
assert.deepEqual(prefs.favoriteFilms,['Neón 800']);

prefs={...prefs,fish:true,light:{kind:'prism',amount:40},grain:40,halation:42,push:1,film:'Neón 800'};
render().find(node=>node.type==='button'&&node.props.children==='Restablecer valores').props.onPress();
assert.deepEqual([prefs.film,prefs.fish,prefs.light,prefs.grain,prefs.push,prefs.halation],['Original',true,prefs.light,40,undefined,undefined]);
assert.deepEqual(prefs.favoriteFilms,['Neón 800']);

mock.module('../../src/camera/effect-art',()=>({EffectArt:'art'}));
const {EffectStrip,EffectEditor,EffectButton}=await import('../../src/camera/effect-strip');
const {initialEffect}=await import('../../src/camera/camera-effect');
let active=initialEffect('Ninguno'),draft,open=false;
EffectButton({open,toggle:()=>open=!open}).props.onPress();
assert.ok(open);
const strip=()=>render(EffectStrip({effect:active,select:value=>active=value,edit:value=>draft=value,close:()=>open=false}));
const editor=()=>render(EffectEditor({effect:draft,update:value=>draft=value,cancel:()=>draft=undefined,save:()=>active=draft}));
const press=name=>strip().find(node=>node.type==='press'&&node.props.children?.[1]?.props.children===name).props.onPress();
for(const [name,labels] of Object.entries({
 Grano:['Cantidad','Tamaño'],Destellos:['Intensidad','Cantidad','Tamaño'],Luces:['Intensidad','Posición'],
 Resplandor:['Intensidad','Radio'],Polvo:['Cantidad','Tamaño'],'Ojo de pez':['Intensidad','Distorsión'],Kira:['Cantidad','Tamaño'],Prisma:['Intensidad','Dirección'],
})){
 press(name);
 assert.equal(active.name,name);
 press(name);
 const controls=()=>editor().filter(node=>node.type==='control').map(node=>node.props);
 assert.deepEqual(controls().map(item=>item.name),labels);
 controls()[0].onChange(27);
 editor().find(node=>node.props.label==='Cancelar').props.onPress();
 assert.deepEqual(active,initialEffect(name));
 press(name);
 controls()[0].onChange(42);
 editor().find(node=>node.type==='press').props.onPress();
 assert.deepEqual(draft,initialEffect(name));
 controls()[0].onChange(33);
 editor().find(node=>node.props.label==='Aplicar').props.onPress();
 assert.equal(active.amount,33);
}
press('Ninguno');
assert.equal(active.name,'Ninguno');
