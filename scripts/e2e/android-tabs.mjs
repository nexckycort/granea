// Start on the Spanish roll of a fresh install that only has the sample photos, with camera permission not granted yet.
// Leaves the permission ungranted.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap} from './device.mjs';

// Both back controls leave the immersive camera.
await tap('Cámara');
await find('Tu cámara de película');
await find('Volver');
assert.ok(!snapshot().some(node=>node.label==='Presets'),'The tab bar is still visible');
run('back');
await find('Continuar');

// The samples are not the user's memories.
await tap('Collages');
await tap('Recuerdos');
await find('Aún no hay recuerdos');
await find('Importar fotos');
assert.ok(!snapshot().some(node=>node.label==='Guardar página'),'Sample photos were shown as memories');
await tap('Rollos');
await tap('Abrir la cámara');
await find('Tu cámara de película');
await tap('Volver');
await find('Collages',true);
await tap('Fotos');
await find('Continuar');
console.log('Camera tab, permission notice and empty memories passed');
