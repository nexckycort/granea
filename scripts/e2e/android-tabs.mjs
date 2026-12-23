// Start on the Spanish roll of a fresh install that only has the sample photos, with camera permission not granted yet.
// Leaves the permission ungranted.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap} from './device.mjs';

// The camera is a tab: the bar stays, it is the selected one, and Back returns to the roll.
await tap('Cámara');
await find('Permitir acceso a la cámara');
await find('Cámara',true);
assert.ok(!snapshot().some(node=>node.label==='Volver'),'The camera opened as a page');
run('back');
await find('Continuar');

// The samples are not the user's memories.
await tap('Herramientas');
await tap('Recuerdos');
await find('Aún no hay recuerdos');
await find('Importar fotos');
assert.ok(!snapshot().some(node=>node.label==='Guardar página'),'Sample photos were shown as memories');
await tap('Rollos');
await tap('Abrir la cámara');
await find('Permitir acceso a la cámara');
await tap('Fotos');
await find('Continuar');
console.log('Camera tab, permission notice and empty memories passed');
