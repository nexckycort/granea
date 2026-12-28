// QA camera in single-shot mode, unlimited roll, non-private scene.
// The pair stays in the library so it can be inspected after the test.
import {find,run,snapshot,tap,wait} from './device.mjs';
async function drive(label,direction){
 await tap('Ajustes de cámara');
 await tap('Disparo');
 await find('Cerrar');
 const visible=()=>snapshot().find(n=>n.enabled&&['Una foto','Ráfaga ×3','Ráfaga ×6','Movimiento ×2','Medio fotograma ×2'].includes(n.label));
 for(let i=0;i<5&&!visible();i++){
  run('swipe','520','1560','520','1040');
  await wait(350);
 }
 for(let i=0;i<3;i++){
  if(snapshot().some(n=>n.label===label&&n.enabled))break;
  const {y,height}=visible().rect;
  const row=String(Math.round(y+height/2));
  run('swipe',direction?'800':'150',row,direction?'150':'800',row);
  await wait(350);
 }
 await tap(label);
 await find(label,true);
 await tap('Cerrar');
}
await tap('Cámara');
await find('Capturar foto');
await drive('Medio fotograma ×2',true);
await tap('Capturar foto');
// The pair opens on its own, because nothing else is touched while it develops.
await find('Half Frame',true);
await tap('Volver');
await find('Capturar foto');
await drive('Una foto',false);
await tap('Volver');
await find('Continuar');
