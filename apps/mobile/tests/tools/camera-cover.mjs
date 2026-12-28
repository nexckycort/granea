import {mock} from 'bun:test';
import './jsx.mjs';
import assert from 'node:assert/strict';

const changes=[];
mock.module('expo-brightness',()=>({
 getBrightnessAsync:async()=>{throw new Error('unavailable');},
 setBrightnessAsync:async value=>{changes.push(value);},
}));
mock.module('react',()=>({
 useSyncExternalStore:(_,read)=>read(),useMemo:run=>run(),useCallback:fn=>fn,memo:fn=>fn,useState:value=>[value,()=>{}],
}));
mock.module('react-native',()=>({
 AppState:{addEventListener:()=>({remove(){}})},Platform:{OS:'ios'},StyleSheet:{create:x=>x},
 useWindowDimensions:()=>({width:400,height:800}),View:'view',ScrollView:'scroll',Image:'image',Text:'text',FlatList:'list',
}));
const {withScreenFlash,ScreenFlash}=await import('../../src/camera/screen-flash.tsx');
let shots=0;
await withScreenFlash(async()=>{assert.equal(ScreenFlash().props.testID,'screen-flash');shots++;});
assert.equal(shots,1);
assert.equal(ScreenFlash(),null);
assert.deepEqual(changes,[]);

mock.module('expo-router',()=>({router:{}}));
mock.module('react-native-svg',()=>({default:'svg',Defs:'defs',LinearGradient:'gradient',Rect:'rect',Stop:'stop'}));
mock.module('lucide-react-native',()=>({ArrowUpRight:'arrow',CheckSquare:'check',SettingsIcon:'settings'}));
mock.module('../../src/components/ui/ui',()=>({Txt:'txt',IconButton:'icon',Sheet:'sheet',Segments:'segments',Button:'button',Title:'title'}));
mock.module('../../src/components/ui/dialog',()=>({showDialog(){}}));
mock.module('../../src/components/ui/tab-header',()=>({TabHeader:'header'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/render/engine',()=>({PhotoRender:'render'}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/editor/darkroom',()=>({Dial:'dial'}));
mock.module('../../src/film/film-controls',()=>({FilmControls:'film'}));
const {freshEdit}=await import('../../src/editor/model.ts');
const {RollHeader}=await import('../../src/library/roll-header.tsx');
const {Darkroom}=await import('../../src/camera/darkroom.tsx');
function* nodes(tree){
 if(Array.isArray(tree)){for(const child of tree)yield* nodes(child);}
 else if(tree?.props){yield tree;yield* nodes(tree.props.children);}
}
const photo={id:'test',width:400,height:300,preview:'portrait',history:[],face:{id:'subject'},edit:freshEdit()};
const cover=RollHeader({lead:photo,width:400,height:300});
assert.equal([...nodes(cover)].find(node=>node.type==='render').props.face,photo.face);
const preview=[...nodes(Darkroom({photo}))].find(node=>node.props.view==='Revelado');
const split=preview.type({...preview.props,view:'Dividido'});
const drag=[...nodes(split)].find(node=>node.props.onResponderGrant);
assert.equal(drag.props.onResponderGrant({nativeEvent:{locationX:100}}),true);
