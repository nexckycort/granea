// Use the bundled portrait on a Spanish test library. Discard the trial edits.
import {openPhoto,run,find,tap,snapshot,wait} from './device.mjs';
await openPhoto('Retrato.jpg');
await find('Exportar');
if(!snapshot().some(n=>n.label==='Retoque')){
 const {x,y,width,height}=(await find('Efectos')).rect;
 run('swipe',String(Math.round(x+width/2)),String(Math.round(y+height/2)),'80',String(Math.round(y+height/2)));
}
await tap('Retoque');
await tap('Natural');
await find('Natural',true);
await tap('Labial');
await tap('Tono 2');
await wait(1200);
await find('Tono 2',true);
await tap('Cancelar ajustes');
await tap('Volver');
await find('Cámara');
console.log('Portrait makeup and lipstick survived rendering');
