// Use a dedicated Spanish QA library with an unedited bundled portrait.
// A real cold restart must retain a draft and then respect explicit cancellation.
import {appId,openPhoto,openTool,run,find,tap,wait} from './device.mjs';

async function openCrop(){
 await openPhoto('Retrato.jpg');
 await openTool('Recorte',60);
}
function restart(){
 run('close',appId);
 run('open',appId);
}
await openCrop();
await find('Libre',true);
await tap('1:1');
await find('1:1',true);
await wait(1200);
restart();
await openCrop();
await find('1:1',true);
await tap('4:5');
await find('4:5',true);
await wait(1200);
await tap('Cancelar ajustes');
await find('Ver original');
await wait(800);
restart();
await openCrop();
await find('1:1',true);
await tap('Cancelar ajustes');
await tap('Deshacer');
await tap('Recorte');
await find('Libre',true);
await tap('Cancelar ajustes');
await tap('Volver');
await find('Continuar');
console.log('Android recovered the interrupted crop, discarded the cancelled crop and retained the original');
