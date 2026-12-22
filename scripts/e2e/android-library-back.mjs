// Start at the top of Carrete with at least one sample photo.
import {find,run,tap} from './device.mjs';
for(const label of ['Álbumes','Favoritas','Lote']){
 await find('Continuar');
 await tap(label);
 await find(label==='Lote'?'Cancelar selección':'Recientes');
 run('back');
 await find('Continuar');
 await find('Álbumes');
}
console.log('Android Back returned to Carrete from albums, favorites and batch selection');
