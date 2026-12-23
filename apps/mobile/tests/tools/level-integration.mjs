import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react-native',()=>({View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Chips:'chips',Txt:'txt'}));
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
const {Guides,GearSettings}=await import('../../src/camera/gear.tsx');
const gear={grid:true};
function toggle(label){
 const settings=GearSettings({gear,change:patch=>Object.assign(gear,patch)});
 settings.props.children.find(child=>child?.props?.children===label).props.onPress();
 return Guides(gear).props.children.at(-1);
}
toggle('Mostrar nivel').type();
onUI=true;
assert.equal(worklet().opacity,0);
sensor.value={x:0,y:9.8};
assert.equal(worklet().backgroundColor,'#98FFAE');
sensor.value={x:5,y:5};
assert.equal(worklet().transform[0].rotate,Math.PI/4+'rad');
onUI=false;
assert.equal(toggle('Ocultar nivel'),false);
assert.equal(gear.grid,true);
