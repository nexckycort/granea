import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {groupNames} from '../../src/editor/selective-paste';

const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
let state;
mock.module('react',()=>({useState:initial=>[state??=initial,next=>{state=typeof next==='function'?next(state):next;}]}));
mock.module('react-native',()=>({View:'view',ScrollView:'scroll'}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Sheet:'sheet',Toggle:'toggle',Txt:'txt'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
mock.module('../../src/theme/theme',()=>({C:{}}));
const {PasteOptions}=await import('../../src/library/paste-options');
let applied;
function render(){
 const sheet=PasteOptions({count:2,close(){},apply:groups=>{applied=groups;}});
 const [,row,list,button]=sheet.props.children;
 const action=row.props.children[1].props;
 const toggles=list.props.children.map(item=>item.props.children[1].props);
 return {action,toggles,button:button.props};
}
assert.ok(render().toggles.every(t=>t.value));
assert.equal(render().action.children.props.children,'Desmarcar todos');
render().toggles[0].onChange(false);
assert.equal(render().action.children.props.children,'Seleccionar todos');
render().button.onPress();
assert.deepEqual(applied,groupNames.slice(1));
render().action.onPress();
render().button.onPress();
assert.deepEqual(applied,groupNames);
render().action.onPress();
assert.ok(render().toggles.every(t=>!t.value));
assert.equal(render().button.disabled,true);
state=undefined;
assert.ok(render().toggles.every(t=>t.value));
