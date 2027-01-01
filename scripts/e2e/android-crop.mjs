// Isolated Spanish QA roll, unedited Retrato.jpg. Restore the original after applying.
import assert from 'node:assert/strict';
import {find,findStill,openPhoto,openTool,run,tap} from './device.mjs';

const preview='Mantén pulsado para comparar y pellizca para ampliar';
await openPhoto('Retrato.jpg');
const before=(await findStill(preview)).rect;
await openTool('Recorte',60);
await find('Libre',true);
const {x,y,width,height}=(await findStill('Arrastra los bordes para recortar o el centro para mover')).rect;
function drag(u,v,toU,toV){
 run('swipe',...[x+width*u,y+height*v,x+width*toU,y+height*toV].map(n=>String(Math.round(n))));
}
drag(.03,.03,.35,.18);
await find('Deshacer');
drag(.65,.55,.50,.48);
await tap('Deshacer');
await find('Rehacer');
await tap('Aplicar ajustes');
const after=(await findStill(preview)).rect;
assert.ok(after.width/after.height<.9*before.width/before.height,'Corner drag must narrow the photo');
await tap('Deshacer');
assert.deepEqual((await findStill(preview)).rect,before);
await tap('Volver');
