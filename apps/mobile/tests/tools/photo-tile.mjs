import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {photoSelection} from '../../src/library/photo-selection';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react-native',()=>({View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({Check:'check'}));
mock.module('react-native-reanimated',()=>({default:{View:'animated'}}));
mock.module('../../src/components/ui/motion',()=>({dur:{},spring:{}}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
const felt=[];
mock.module('../../src/components/ui/haptics',()=>({haptic:kind=>felt.push(kind)}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
const {PhotoTile}=await import('../../src/library/photo-tile.tsx');

let mode={kind:'browse'},opened=0;
const toggle=()=>{mode=photoSelection(mode,{type:'toggle',id:'a'});};
const tile=()=>{
 const selecting=mode.kind==='batch';
 return PhotoTile({name:'a',selecting,checked:selecting&&mode.ids.includes('a'),press:()=>selecting?toggle():opened++,select:toggle}).props;
};
// React Native calls onPress on release unless the tile still has a long press handler by then.
const hold=()=>{tile().onLongPress();if(!tile().onLongPress)tile().onPress();};
tile().onPress();
assert.equal(opened,1);
assert.equal(mode.kind,'browse');

hold();
assert.deepEqual(mode.ids,['a']);
assert.deepEqual(felt,['hold']);
assert.equal(tile().accessibilityState.selected,true);
hold();
assert.deepEqual(mode.ids,[]);
tile().onPress();
assert.deepEqual(mode.ids,['a']);
tile().onPress();
assert.deepEqual(mode.ids,[]);
assert.equal(opened,1);

mode={kind:'browse'};
tile().onAccessibilityAction({nativeEvent:{actionName:'select'}});
assert.deepEqual(mode.ids,['a']);
