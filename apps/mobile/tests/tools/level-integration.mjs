import {mock} from 'bun:test';
import './jsx.mjs';
import assert from 'node:assert/strict';
mock.module('react-native',()=>({View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Chips:'chips',Group:'group',ToggleRow:'toggle',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
const sensor={value:{x:0,y:0}};
let worklet;
let onUI=false;
mock.module('react-native-reanimated',()=>({
 default:{View:'animated'},SensorType:{GRAVITY:9},
 useAnimatedSensor(type){
  assert.equal(type,9);
  return {get sensor(){
   assert.ok(!onUI,'Only the shared value may cross into the UI worklet');
   return sensor;
  }};
 },
 useAnimatedStyle(fn){worklet=fn;},
}));
const {Guides,CompositionGuide,GallerySettings}=await import('../../src/camera/gear.tsx');
const gear={};
const render=()=>CompositionGuide({gear,change:patch=>Object.assign(gear,patch)}).props.children;
const toggle=on=>render()[1].props.children.props.onChange(on);
const option=label=>render()[2].props.children.find(row=>row.props.accessibilityLabel===label).props;
assert.equal(render()[2],false);
toggle(true);
assert.equal(option('Solo líneas de cuadrícula').accessibilityState.checked,true);
option('Solo nivel').onPress();
assert.equal(gear.grid,false);
toggle(false);
assert.equal(render()[2],false);
toggle(true);
assert.equal(option('Solo nivel').accessibilityState.checked,true);
option('Líneas de cuadrícula y nivel').onPress();
assert.equal(gear.grid,true);
Guides(gear).props.children.at(-1).type();
onUI=true;
assert.equal(worklet().opacity,0);
sensor.value={x:0,y:9.8};
assert.equal(worklet().backgroundColor,'#98FFAE');
sensor.value={x:5,y:5};
assert.equal(worklet().transform[0].rotate,Math.PI/4+'rad');
onUI=false;
option('Solo líneas de cuadrícula').onPress();
assert.equal(Guides(gear).props.children.at(-1),false);
assert.equal(gear.grid,true);

const settings=GallerySettings({gear,change:patch=>Object.assign(gear,patch)});
const rows=settings.props.children.filter(child=>child.type==='group').flatMap(group=>group.props.children);
assert.deepEqual(rows.map(row=>row.props.title),['Foto revelada']);
rows[0].props.onChange(true);
assert.equal(gear.keepDeveloped,true);
assert.equal(gear.keepOriginal,undefined);
