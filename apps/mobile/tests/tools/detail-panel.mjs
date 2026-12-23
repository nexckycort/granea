// Drives the real panel with plain element objects in place of native views.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx,Fragment:'fragment'}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx,Fragment:'fragment'}));
mock.module('react',()=>({memo:fn=>fn,useCallback:fn=>fn}));
mock.module('react-native',()=>({ScrollView:'scroll'}));
mock.module('../../src/components/ui/ui',()=>({Control:'control',Txt:'text'}));
mock.module('../../src/theme/theme',()=>({C:{}}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
const {DetailPanel}=await import('../../src/editor/detail-panel');
const {freshEdit}=await import('../../src/editor/model');

let edit=freshEdit();
function render(){
 const nodes=DetailPanel({edit,change:delta=>{edit={...edit,...delta};}}).props.children;
 return nodes.map(node=>typeof node.type==='function'?node.type(node.props):node);
}
const names=()=>render().map(node=>node.props.name??node.props.children);
const slider=name=>render().find(node=>node.props.name===name);

assert.deepEqual(names(),['Claridad','Quitar neblina','Nitidez','Reducir ruido','Desenfoque']);
assert.equal(slider('Quitar neblina').props.min??-100,-100);
assert.equal(slider('Reducir ruido').props.min,0);
slider('Quitar neblina').props.onChange(-30);
slider('Reducir ruido').props.onChange(45);
assert.deepEqual(edit.cleanup,{dehaze:-30,noise:45});
assert.equal(slider('Quitar neblina').props.value,-30);
slider('Nitidez').props.onChange(20);
assert.equal(edit.sharpness,20);
slider('Quitar neblina').props.onChange(0);
slider('Reducir ruido').props.onChange(0);
assert.equal(edit.cleanup,undefined,'neutral sliders must leave no trace in the edit');

// Too many spatial layers: the slider gives way to a reason, but one in use stays reachable.
edit={...freshEdit(),layers:Array.from({length:6},(_,i)=>({id:String(i),type:'gaussian-blur',amount:30,intensity:100,enabled:true}))};
assert.equal(slider('Reducir ruido'),undefined);
assert.ok(names().includes('Desactiva un efecto espacial para reducir el ruido.'));
edit={...edit,cleanup:{dehaze:0,noise:20}};
assert.ok(slider('Reducir ruido'));

edit={...freshEdit(),composition:{kind:'half-frame'}};
assert.equal(slider('Quitar neblina'),undefined);
assert.ok(slider('Reducir ruido'));
