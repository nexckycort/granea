// Spanish QA roll, camera permission granted, minimal mode and dials off.
import assert from 'node:assert/strict';
import {find,tap,wait} from './device.mjs';

await tap('Cámara');
const shutter=(await find('Capturar foto')).rect;
const lens=(await find('Cambiar cámara')).rect;
assert.ok(lens.x>shutter.x&&Math.abs(lens.y-shutter.y)<shutter.height/2);
await tap('Ajustes de cámara');
for(const label of ['Formato','Efectos','Exposición','Disparo','Opciones avanzadas'])await find(label);
assert.equal((await find('Capturar foto')).rect.y,shutter.y);
await tap('Formato');
await find('Del perfil');
await tap('Cerrar');
await wait(500);
await tap('Ajustes de cámara');
await tap('Efectos');
await find('Películas');
await find('Kits');
await tap('Cerrar');
await wait(500);
await tap('Explorar cámaras');
await find('Buscar filtros');
await find('Favoritos');
await tap('Volver');
await wait(500);
assert.equal((await find('Capturar foto')).rect.y,shutter.y);
await tap('Volver');
