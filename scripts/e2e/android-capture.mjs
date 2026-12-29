// Creates a photo in the QA library. Use a non-private scene and single-shot mode.
import assert from 'node:assert/strict';
import {find,findStill,tap,run,wait,waitForDevelopment} from './device.mjs';
await tap('Cámara');
await tap('Capturar foto');
// The photo develops behind the viewfinder, which stays open.
await waitForDevelopment();
await tap('Fotos tomadas');
await find('Compartir…');
const {rect}=await findStill('Compartir…');
const width=2*rect.x+rect.width;
const row=String(Math.round(rect.y/2));
const pageLabels=()=>JSON.parse(run('snapshot','--json')).data.nodes.map(node=>node.label);
assert.ok(pageLabels().some(label=>/^1 \/ [0-9]+$/.test(label)));
run('swipe',String(Math.round(width*.8)),row,String(Math.round(width*.2)),row);
await wait(650);
assert.ok(pageLabels().some(label=>/^2 \/ [0-9]+$/.test(label)));
await find('Guardar');
await tap('Editar');
await find('Guardar');
await tap('Volver');
await find('Compartir…');
run('back');
await find('Capturar foto');
await tap('Volver');
await find('Continuar');
console.log('Capture, editor and return to active camera passed');
