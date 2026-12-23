// Start on the Spanish sample roll in an isolated QA install, with Ciudad.jpg unedited. Leaves it unedited.
// Set GRANEA_PHOTO to use another unedited sample.
import assert from 'node:assert/strict';
import {find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

const photo=process.env.GRANEA_PHOTO??'Ciudad.jpg';
const middle=({rect})=>[Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)];

// The photo returns to its place in the roll, which keeps its scroll.
const before=await find(photo);
await openPhoto(photo);
await tap('Volver');
const after=await find(photo);
assert.deepEqual(after.rect,before.rect,'The roll moved while the photo was open');

// A panel closed by mistake can be brought back with its changes.
await openPhoto(photo);
await tap('Luz');
await find('Exposición');
const [x,y]=middle(snapshot().find(node=>node.label==='Exposición'&&node.kind==='seekbar'));
run('swipe',String(x),String(y),String(x+150),String(y));
await tap('Cancelar ajustes');
await tap('Deshacer');
await find('Cancelar ajustes');
await tap('Cancelar ajustes');
// Discarding it again is offered for undo only if the adjustment had come back.
await find('Deshacer');
await find('Ver original');

// A curve point follows a vertical drag, and the panel stays where it is.
await tap('Luz');
await tap('Curvas');
// The panel content rises into place.
await wait(1500);
const tab=await find('RGB');
const linear=await find('Lineal');
const center=String(Math.round(tab.rect.x+tab.rect.width*2));
run('swipe',center,String(linear.rect.y-60),center,String(tab.rect.y+tab.rect.height+60));
await wait(500);
assert.deepEqual((await find('RGB')).rect,tab.rect,'The panel scrolled with the curve');
await tap('Cancelar ajustes');
await find('Deshacer');
await tap('Volver');
await find(photo);
console.log('Photo returned to its place, a discarded panel came back, and the curve kept its drag');
