// Marks a camera as a favorite and removes it again. Needs Patio 120 out of the favorites.
import assert from 'node:assert/strict';
import {find,findStill,run,snapshot,tap} from './device.mjs';

const name='Patio 120',marked=name+', Favoritas';
async function hold(label){
 const {rect}=await findStill(label);
 run('longpress',String(Math.round(rect.x+rect.width/2)),String(Math.round(rect.y+rect.height/2)),'800');
}
await tap('Cámara');
await find('Capturar foto');
await tap('Explorar cámaras');
const input=await find('Nombre, formato o escena');
run('press','@'+input.ref);
// Not the whole name, or the search field would carry the label of the camera.
run('type','Patio');
await hold(name);
await find(marked);
await tap(marked);
await find('Capturar foto');
await hold(marked);
await find(name);
assert.ok(!snapshot().some(node=>node.label===marked));
console.log('Holding a camera marks and unmarks it passed');
