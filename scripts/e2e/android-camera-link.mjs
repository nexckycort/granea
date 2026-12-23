// Start on the Spanish roll with at least one photo and camera permission granted.
import assert from 'node:assert/strict';
import {appId,find,run,snapshot,tap} from './device.mjs';
const link=()=>run('open',appId,'granea://camera');
const back=()=>snapshot().some(node=>node.label==='Volver');

// Over the library, the link of the system tile opens the camera tab.
await find('Continuar');
link();
await find('Capturar foto');
await find('Cámara',true);
assert.ok(!back(),'The camera opened as a page over the library');
run('back');

// Over an open photo it must not close the editor, which could hold unsaved changes.
await tap('Continuar');
await find('Exportar');
link();
await find('Capturar foto');
assert.ok(back(),'The link closed the editor');
await tap('Volver');
await find('Exportar');
await tap('Volver');
await find('Continuar');
console.log('Camera link opened the tab and kept an open editor');
