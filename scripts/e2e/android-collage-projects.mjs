// Onboarded Spanish QA library with the bundled Retrato.jpg. Start on Fotos, with permission to save photos.
// Saves one 3240 × 4320 JPG to the gallery. Projects created by this script are deleted at the end.
import assert from 'node:assert/strict';
import {appId,find,run,snapshot,tap,wait} from './device.mjs';

const template='Protagonista',card='Abrir proyecto · '+template;
const count=label=>snapshot().filter(node=>node.label===label).length;
async function tapStarting(text){
 const end=Date.now()+18000;
 for(;;){
  const node=snapshot().find(item=>item.enabled&&item.label?.startsWith(text));
  if(node){run('press','@'+node.ref);return;}
  assert.ok(Date.now()<end,'Expected a control starting with '+text);
  await wait(250);
 }
}
async function collages(){
 await tap('Collages');
 await find(template);
 await tap('Recientes');
 await find('Recientes',true);
 await wait(1500);
}
async function remove(name){
 await tap('Eliminar proyecto · '+name);
 await tap('Eliminar');
 await wait(1000);
}

await collages();
assert.equal(count(card),0,'Delete earlier projects made from '+template+' first');
await tap('Todas');
await tapStarting('3:4');
await tap(template);
await tap('Agregar página');
await wait(600);
async function swipePage(from,to){
 const {x,y,width,height}=(await find('Páginas')).rect;
 const row=String(Math.round(y+height/2));
 run('swipe',String(Math.round(x+width*from)),row,String(Math.round(x+width*to)),row);
 await wait(600);
}
await swipePage(.2,.8);
await tap('Más opciones');
await find('Mover a la derecha');
run('back');
await wait(500);
await swipePage(.8,.2);
await find('Agregar página');
await tap('Deshacer');
await wait(500);
await tap('Agregar foto');
await tap('Retrato.jpg');
await find('Seleccionar foto');
await find('Ampliación');
await wait(1500);

// The board is still open, so only the autosave can bring it back.
run('close',appId);
run('open',appId);
await collages();
assert.equal(count(card),1,'The collage was lost with the process');
await tap(card);
await find('Seleccionar foto');
assert.equal(count('Agregar foto'),0,'The reopened collage lost its photo');

// Leaving saves without asking.
run('back');
await find(card);
await tap('Duplicar proyecto · '+template);
await find('Abrir proyecto · '+template+' · Copia');
await remove(template);
assert.equal(count(card),0);

// The copy must keep working after the project it shares files with is gone.
await tap('Abrir proyecto · '+template+' · Copia');
await find('Seleccionar foto');
await tapStarting('Exportar');
await tap('3x');
await find('3x',true);
await tap('Guardar en el dispositivo');
// The result is a short message, which an interactive snapshot leaves out.
for(const end=Date.now()+60_000;!JSON.parse(run('snapshot','--json')).data.nodes.some(node=>node.label==='Exportación completada');await wait(200))
 assert.ok(Date.now()<end,'The export did not finish');
run('back');
await find('Abrir proyecto · '+template+' · Copia');
await remove(template+' · Copia');
assert.equal(count('Abrir proyecto · '+template+' · Copia'),0);
await tap('Todas');
await find('Collages');
console.log('Android kept the collage through a process death, exported a copy at 3x and deleted both projects');
