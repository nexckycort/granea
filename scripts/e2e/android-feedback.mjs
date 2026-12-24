// Spanish QA phone with a network connection and a build that has a Nexo development key.
// Sends one message to the development environment and leaves error reports turned on.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait} from './device.mjs';

const reports=()=>snapshot().find(node=>node.label==='Enviar informes de errores');

await tap('Configuración');
await find('Reportar un error');
await tap('Enviar informes de errores');
await wait(500);
run('back');
await tap('Configuración');
await find('Enviar informes de errores');
assert.notEqual(reports()?.checked,true,'The choice was lost on leaving Settings');
await tap('Enviar informes de errores');
await tap('Pedir una función');
const message=await find('Me gustaría poder…');
run('fill','@'+message.ref,'Prueba automática');
await tap('Enviar');
await find('Cerrar');
// The interactive snapshot leaves plain text out. Without a connection the text is another one.
assert.ok(run('snapshot','--json').includes('Recibimos tu mensaje.'),'The message did not reach Nexo');
await tap('Cerrar');
await find('Pedir una función');
run('back');
console.log('Error reports can be turned off and a request reaches Nexo');
