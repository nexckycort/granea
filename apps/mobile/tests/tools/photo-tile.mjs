import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {photoSelection} from '../../src/library/photo-selection';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
let place=null;
mock.module('react',()=>({useRef:()=>({current:place}),useEffect(){}}));
mock.module('react-native',()=>({View:'view',StyleSheet:{create:x=>x}}));
mock.module('lucide-react-native',()=>({Check:'check'}));
mock.module('react-native-reanimated',()=>({default:{View:'animated'}}));
mock.module('../../src/components/ui/motion',()=>({dur:{},spring:{}}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
const felt=[];
mock.module('../../src/components/ui/haptics',()=>({haptic:kind=>felt.push(kind)}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
const {PhotoTile}=await import('../../src/library/photo-tile.tsx');

let mode={kind:'browse'},opened=0,origin;
const toggle=()=>{mode=photoSelection(mode,{type:'toggle',id:'a'});};
const tile=()=>{
 const selecting=mode.kind==='batch';
 return PhotoTile({name:'a',selecting,checked:selecting&&mode.ids.includes('a'),press:from=>{origin=from;if(selecting)toggle();else opened++;},select:toggle}).props;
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

// A photo that opens tells where it was, so it can grow from there. A photo being marked does not wait for that.
place={measureInWindow:done=>done(1,2,3,4)};
mode={kind:'browse'};
tile().onPress();
assert.equal(opened,2);
assert.deepEqual(origin,{x:1,y:2,width:3,height:4});
mode={kind:'batch',ids:[]};
tile().onPress();
assert.equal(origin,undefined);
assert.deepEqual(mode.ids,['a']);
