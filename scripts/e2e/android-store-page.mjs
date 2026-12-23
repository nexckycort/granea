// Spanish QA phone with the Play Store installed. Opens the store page and leaves it. Never rates the app.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait} from './device.mjs';

await tap('Configuración');
await tap('Acerca de Granea');
await find('Licencia');
await tap('Valorar Granea');
const end=Date.now()+15000;
while(snapshot().some(node=>node.label==='Valorar Granea')&&Date.now()<end)await wait(250);
assert.ok(!snapshot().some(node=>node.label==='Valorar Granea'),'The store did not open');
run('back');
await find('Valorar Granea');
run('back');
run('back');
console.log('The store page opens from About and Back returns to Granea');
