// Start on the Spanish QA roll with camera permission granted. Restore the previous format.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait,tapWithValue} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
await tap('Ajustes de cámara');
await find('9:16 · Historia');
const formats=['Del perfil','1:1','4:5 · Feed','9:16 · Historia','2:3','Pantalla completa','3:4','16:9','3:2','4:3'];
const previous=snapshot().find(n=>n.selected&&formats.includes(n.label));
assert.ok(previous);
await tap('9:16 · Historia');
run('back');
await wait(700);
try{
 const shutter=(await find('Capturar foto')).rect;
 const lens=(await find('Cambiar cámara')).rect;
 assert.ok(lens.y>=0&&shutter.y>lens.y+lens.height);
 assert.ok(!snapshot().some(n=>n.label==='Usar visor sin filtro'));
 const x=String(Math.round(shutter.x+shutter.width/2));
 run('swipe',x,String(Math.round(shutter.y-20)),x,String(Math.round(lens.y+30)));
 await wait(600);
 assert.equal((await find('Capturar foto')).rect.y,shutter.y);
 assert.equal((await find('Cambiar cámara')).rect.y,lens.y);
 // At full screen, the list of lights once grew over the shutter and pushed it out.
 await tap('Ajustes de cámara');
 await tap('Pantalla completa');
 run('back');
 await wait(700);
 await tapWithValue('Luz');
 const list=(await find('Velo cálido')).rect;
 assert.ok(list.height<shutter.height);
 assert.ok(Math.abs((await find('Capturar foto')).rect.y-shutter.y)<4);
 await tap('Volver a los ajustes');
}finally{
 await tap('Ajustes de cámara');
 await tap(previous.label);
 run('back');
 await wait(500);
 await tap('Volver');
}
