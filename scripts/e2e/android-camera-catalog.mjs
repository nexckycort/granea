import assert from 'node:assert/strict';
import {find,searchCamera,tap,snapshot} from './device.mjs';

await searchCamera('CCD');
await find('Costa azul');
await find('Píxel de bolsillo');
assert.ok(!snapshot().some(n=>n.label==='Campo 35'));
await tap('Cerrar');
await find('Capturar foto');
await tap('Volver');
await find('Continuar');
