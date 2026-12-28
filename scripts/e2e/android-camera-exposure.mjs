// Start on Home with the dials enabled, minimal mode off and a rear camera supporting exposure bias.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
const dial=()=>snapshot().find(node=>node.label?.startsWith('Exposición de cámara'));
const before=dial();
assert.ok(before,'Enable the camera dials first');
const {x,y,width,height}=before.rect;
const cx=Math.round(x+width/2),cy=Math.round(y+height/2);
for(const direction of [-1,1,-1,1]){
 run('swipe',String(cx),String(cy),String(cx),String(cy+direction*Math.round(height*.8)),'350');
 await wait(500);
 await find('Capturar foto');
 assert.ok(dial());
 if(direction===-1)assert.notEqual(dial().label,before.label);
}
await tap(dial().label);
await find('Capturar foto');
await tap('Volver');
