// Use a dedicated Spanish QA library with an unedited bundled portrait.
// A real cold restart must retain a draft and then respect explicit cancellation.
import {openPhoto,run,find,tap,snapshot,wait} from './device.mjs';

async function openCrop(){
 await openPhoto('Retrato.jpg');
 await find('Exportar');
 if(!snapshot().some(n=>n.label==='Recorte')){
  const {x,y,width,height}=(await find('Efectos')).rect;
  run('swipe',String(Math.round(x+width/2)),String(Math.round(y+height/2)),'60',String(Math.round(y+height/2)));
 }
 await tap('Recorte');
}
function restart(){
 run('close','cc.evuo.granea');
 run('open','cc.evuo.granea');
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
