// Spanish QA roll, camera permission granted.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait} from './device.mjs';

await tap('Cámara');
const shutter=(await find('Capturar foto')).rect;
const lens=(await find('Cambiar cámara')).rect;
assert.ok(lens.x>shutter.x&&Math.abs(lens.y-shutter.y)<shutter.height/2);
await tap('Ajustes de cámara');
for(const label of ['Formato','Efectos','Exposición','Disparo','Opciones avanzadas'])await find(label);
assert.equal((await find('Capturar foto')).rect.y,shutter.y);
const timer=(await find('Temporizador')).rect;
run('press',String(Math.round(shutter.x+shutter.width/2)),String(Math.round(timer.y*0.55)));
await find('Explorar cámaras');
assert.ok(!snapshot().some(node=>node.label==='Opciones avanzadas'));
await tap('Ajustes de cámara');
for(let i=0;i<4;i++){
 await tap('Disparo');
 await find('Temporizador');
}
await tap('Opciones avanzadas');
const effects='Revelar con efectos variados';
const initial=(await find(effects)).checked;
await tap(effects);
await wait(350);
assert.equal((await find(effects)).checked,!initial);
await tap(effects);
await find('Foto revelada');
assert.ok(!snapshot().some(node=>['Foto original','Visor','Ojo de pez'].includes(node.label)));
await tap('Cerrar');
await wait(500);
await tap('Ajustes de cámara');
for(let i=0;i<4;i++){
 await tap('Formato');
 await find('Temporizador');
 await find('Opciones avanzadas');
 assert.ok(!snapshot().some(node=>node.label==='Del perfil'));
}
await tap('Efectos');
await find('Original');
await find('Grano');
const fish=(await find('Ojo de pez')).checked;
await tap('Ojo de pez');
await wait(350);
assert.equal((await find('Ojo de pez')).checked,!fish);
await tap('Ojo de pez');
await tap('Cerrar');
await wait(500);
await tap('Explorar cámaras');
await find('Buscar filtros');
await find('Favoritos');
await tap('Volver');
await wait(500);
assert.equal((await find('Capturar foto')).rect.y,shutter.y);
await tap('Volver');
