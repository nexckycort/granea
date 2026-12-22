// Spanish sample roll. Never press the destructive action.
import {find,run,tap} from './device.mjs';
await tap('Seleccionar fotos');
await tap('Retrato.jpg');
await tap('Acciones (1)');
for(const method of ['back','cancel']){
  await tap('Eliminar de Granea');
  await find('Eliminar');
  if(method==='back')run('back');
  else await tap('Cancelar');
  await find('Eliminar de Granea');
}
run('back');
await find('Acciones (1)');
await tap('Cancelar selección');
await find('Retrato.jpg');
