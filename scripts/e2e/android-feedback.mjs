// Spanish QA phone with a network connection and a build that has a Nexo development key.
// Sends one message to the development environment and leaves error reports turned on.
import assert from 'node:assert/strict';
import {appId,find,run,tap} from './device.mjs';

const reports='Enviar informes de errores';

await tap('Configuración');
await find('Reportar un error');
await find(reports,true);
await tap(reports);
run('close',appId);
run('open',appId);
await tap('Configuración');
assert.equal((await find(reports)).checked,false,'The choice was lost on restart');
await tap(reports);
await find(reports,true);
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
