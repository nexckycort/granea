// Isolate native mocks from other Bun suites. Render the real wheel and press its cameras.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const jsx=(type,props)=>({type,props});
const state=[];
let cursor=0;
const useState=initial=>{
 const i=cursor++;
 if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
 return [state[i],next=>{state[i]=next;}];
};
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx,Fragment:'fragment'}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx,Fragment:'fragment'}));
mock.module('react',()=>({useState,useRef:current=>useState(()=>({current}))[0],useMemo:run=>run(),memo:type=>type}));
mock.module('react-native',()=>({FlatList:'list',StyleSheet:{create:x=>x},Text:'text',TextInput:'input',View:'view'}));
mock.module('lucide-react-native',()=>({LayoutGrid:'grid',Heart:'heart'}));
mock.module('../../src/lib/use-resource',()=>({useResource:()=>({kind:'loading'})}));
mock.module('../../src/lib/asset-file',()=>({assetFile(){}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/render/engine',()=>({PhotoRender:'render'}));
mock.module('../../src/components/ui/ui',()=>({Chips:'chips',Sheet:'sheet',Segments:'segments',Txt:'txt',s:{}}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/components/ui/favorite-badge',()=>({FavoriteBadge:'badge'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>x=>x}));
const felt=[];
mock.module('../../src/components/ui/haptics',()=>({haptic:kind=>felt.push(kind)}));
const {CameraWheel}=await import('../../src/camera/camera-wheel.tsx');
const {cameras}=await import('../../src/camera/analog-camera.ts');

const [first,second]=cameras;
let favorites=[],chosen=[];
const toggleFavorite=id=>{favorites=favorites.includes(id)?favorites.filter(item=>item!==id):[...favorites,id];};
function all(item,match,found=[]){
 if(Array.isArray(item))item.forEach(child=>all(child,match,found));
 else if(item?.props){if(match(item))found.push(item);all(item.props.children,match,found);}
 return found;
}
function render(){
 cursor=0;
 return CameraWheel({items:cameras,favorites,toggleFavorite,select:item=>chosen.push(item.id),look:{profile:first.id,seed:1,exposure:0,temperature:0}});
}
const button=label=>all(render(),item=>item.props.accessibilityLabel===label)[0].props;
all(render(),item=>item.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:400}}});
const wheel=()=>{
 const list=all(render(),item=>item.type==='list'&&item.props.horizontal)[0].props;
 return index=>list.renderItem({item:cameras[index],index});
};
const sheet=()=>all(render(),item=>item.type==='list'&&item.props.numColumns)[0].props;
const badges=item=>all(item,child=>child.type==='badge').length;

// Holding marks the camera under the finger, not the selected one, and does not select it.
assert.equal(badges(wheel()(1)),0);
wheel()(1).props.onLongPress();
assert.deepEqual(favorites,[second.id]);
assert.deepEqual(felt,['hold']);
assert.deepEqual(chosen,[]);
assert.equal(badges(wheel()(1)),1);
assert.equal(badges(wheel()(0)),0);
assert.equal(wheel()(1).props.accessibilityLabel,second.name+', Favoritas');
assert.equal(wheel()(1).props.accessibilityHint,'Quitar de favoritas');

// The button keeps marking the selected camera.
button('Cambiar cámara favorita').onPress();
assert.deepEqual(favorites,[second.id,first.id]);
wheel()(1).props.onLongPress();
assert.deepEqual(favorites,[first.id]);
assert.equal(badges(wheel()(1)),0);

// The list of all cameras answers to the same gesture and stays open.
all(render(),item=>item.type==='press'&&all(item,child=>child.type==='grid').length)[0].props.onPress();
const card=()=>{const {data,renderItem}=sheet();return renderItem({item:data[1]});};
card().props.onLongPress();
assert.deepEqual(favorites,[first.id,second.id]);
assert.equal(badges(card()),1);
assert.equal(all(render(),item=>item.type==='sheet')[0].props.visible,true);
