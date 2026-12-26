import assert from 'node:assert/strict';
import {find,run,tap,snapshot} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
await tap('Explorar cámaras');
const input=await find('Nombre, formato o escena');
run('press','@'+input.ref);
run('type','CCD');
await find('Costa azul');
await find('Píxel de bolsillo');
assert.ok(!snapshot().some(n=>n.label==='Campo 35'));
await tap('Cerrar');
await find('Capturar foto');
await tap('Volver');
await find('Continuar');
