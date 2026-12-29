// Upgrade a Spanish QA install with a full deferred roll and no other pending rolls.
// The old roll must remain available without blocking a new single shot.
import assert from 'node:assert/strict';
import {find,snapshot,tap,wait,waitForDevelopment} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
await wait(700);
const pending=snapshot().find(node=>/^Revelar rollo · (24\/24|36\/36)$/.test(node.label??''));
assert.ok(pending,'Expected a full deferred roll from the previous version');
await tap('Ajustes de cámara');
await tap('Opciones avanzadas');
await find('Foto revelada');
assert.ok(!snapshot().some(node=>['Capacidad del rollo','Simulación de flash'].includes(node.label)));
await tap('Cerrar');
await tap('Capturar foto');
await waitForDevelopment();
await find(pending.label);
