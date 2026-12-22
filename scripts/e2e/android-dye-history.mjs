// Spanish QA library with the bundled portrait. Exercise selection and undo without saving.
import assert from 'node:assert/strict';
import {openPhoto,find,run,snapshot,tap} from './device.mjs';
await find('Continuar');
await openPhoto(snapshot().some(n=>n.label==='Retrato.jpg')?'Retrato.jpg':'Portrait.jpg');
await tap('Laboratorio');
await tap('Retoque con pincel');
await find('Foto. Pinta con un dedo y amplía con dos.');
if(!snapshot().some(n=>n.label==='Cabello')){
 const {x,y,width,height}=(await find('Borrar')).rect;
 const cy=String(Math.round(y+height/2));
 run('swipe',String(Math.round(x+width/2)),cy,'12',cy);
}
await tap('Cabello');
await tap('Seleccionar cabello');
await find('Guardar copia');
await find('Añadir',true);
await tap('Quitar');
await find('Quitar',true);
await tap('Deshacer');
await find('Rehacer');
assert.ok(!snapshot().some(n=>n.label==='Quitar'&&n.selected));
await tap('Rehacer');
await find('Quitar',true);
await tap('Ver original');
await find('Antes');
await tap('Ver retoque');
await tap('Cerrar');
await tap('Descartar');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
