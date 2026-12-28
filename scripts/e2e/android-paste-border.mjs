// Spanish starter library with an unedited portrait. Discard the trial changes.
import assert from 'node:assert/strict';
import {find,openPhoto,openTool,snapshot,tap} from './device.mjs';

await openPhoto('Retrato.jpg');
await openTool('Capas',60);
await tap('Agregar efecto');
await tap('Tira de 35 mm');
await tap('Copiar capas');
await find('Capas copiadas');
assert.ok(!snapshot().some(node=>node.label==='Pegar capas'&&node.enabled),'A second border can be pasted');
await tap('Cancelar ajustes');
await tap('Volver');
await find('Cámara');
