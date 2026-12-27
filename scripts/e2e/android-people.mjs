// Spanish QA library, unedited Grupo.jpg with two front-facing people, first selected.
import {appId,openPhoto,openTool,find,tap,run,snapshot,wait} from './device.mjs';
async function openRetouch(){
 await find('Exportar');
 await openTool('Retoque',80);
}
async function expectLooks(first,second){
 await tap('Persona 1');
 await find(first,true);
 await tap('Persona 2');
 await find(second,true);
}
await openPhoto('Grupo.jpg');
await openRetouch();
await find('Persona 1',true);

// Cancelling discards the settings of everyone.
await tap('Persona 2');
await find('Persona 2',true);
await tap('Coral');
await find('Coral',true);
await tap('Cancelar ajustes');
await openRetouch();
await find('Persona 1',true);
await expectLooks('Sin maquillaje','Sin maquillaje');

// Two people with their own makeup and eyes. Undo inside the panel reaches one change only.
await tap('Persona 1');
await tap('Natural');
await find('Natural',true);
await tap('Persona 2');
await find('Sin maquillaje',true);
await tap('Coral');
await find('Coral',true);
await tap('Noche');
await find('Noche',true);
await tap('Deshacer');
await expectLooks('Natural','Coral');
await tap('Ojos');
await find('Persona 2',true);
await tap('Turquesa');
await find('Turquesa',true);
await tap('Aplicar ajustes');
await find('Ver original');
await wait(1200);

await tap("Laboratorio");
await tap("Cuarto oscuro");
await tap("Aplicar revelado");
await find("Ver original");
await wait(1200);
// Both survive a cold start.
run('close',appId);
run('open',appId);
await openPhoto('Grupo.jpg');
await openRetouch();
await expectLooks('Natural','Coral');
await tap('Ojos');
await tap('Persona 2');
await find('Turquesa',true);
await tap('Persona 1');
await find('Persona 1',true);
if(snapshot().some(n=>n.label==='Turquesa'&&n.selected))throw new Error('Person 1 wears the lenses of person 2');
await tap('Cancelar ajustes');

// The history is back after a restart too, so the photo is left as it was found.
await tap("Deshacer");
await tap('Deshacer');
await tap('Deshacer');
await openRetouch();
await expectLooks('Sin maquillaje','Sin maquillaje');
await tap('Cancelar ajustes');
await tap('Volver');
await find('Continuar');
console.log('Two people kept independent makeup and eyes through undo, cancel and a cold restart');
