// Spanish QA library, Grupo.jpg with two front-facing people, first selected.
import {find,tap,run,snapshot} from './device.mjs';
await tap('Grupo.jpg');
await find('Exportar');
if(!snapshot().some(n=>n.label==='Retoque')){
 const {x,y,width,height}=(await find('Efectos')).rect;
 run('swipe',String(Math.round(x+width/2)),String(Math.round(y+height/2)),'80',String(Math.round(y+height/2)));
}
await tap('Retoque');
await find('Persona 1',true);
await tap('Persona 2');
await find('Persona 2',true);
await tap('Cancelar ajustes');
await tap('Retoque');
await find('Persona 1',true);
await tap('Cancelar ajustes');
await tap('Volver');
await find('Continuar');
