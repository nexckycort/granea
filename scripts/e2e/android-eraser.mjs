// Spanish QA library with the bundled portrait. Erases a large object, and leaves while another is being
// erased. Saves nothing. Use a low-end or mid-range phone, where the search takes seconds.
import assert from 'node:assert/strict';
import {openPhoto,find,findStill,run,snapshot,tap,wait} from './device.mjs';

const stageLabel='Foto. Pinta con un dedo y amplía con dos.';
const middle=({x,y,width,height})=>[String(Math.round(x+width/2)),String(Math.round(y+height/2))];

/** Opens the brushes, covers something with two strokes and presses the button that erases it. */
async function erase(){
 await tap('Laboratorio');
 await tap('Retoque con pincel');
 await find(stageLabel);
 await tap('Borrar');
 const {x,y,width,height}=(await findStill(stageLabel)).rect;
 for(const row of [.47,.53]){
  const line=String(Math.round(y+height*row));
  run('swipe',String(Math.round(x+width*.42)),line,String(Math.round(x+width*.58)),line);
 }
 // The tool and the button have the same name. The button is beside Limpiar.
 const clear=(await findStill('Limpiar')).rect;
 const button=snapshot().find(node=>node.label==='Borrar'&&node.rect.x>clear.x&&Math.abs(node.rect.y-clear.y)<clear.height/2);
 assert.ok(button,'Expected the button that erases');
 run('press',...middle(button.rect));
}

await find('Continuar');
await openPhoto(snapshot().some(node=>node.label==='Retrato.jpg')?'Retrato.jpg':'Portrait.jpg');

// Leaving in the middle must answer at once, and nothing may appear or fail afterwards.
await erase();
const pressed=Date.now();
await tap('Cerrar');
await tap('Descartar');
await find('Laboratorio');
console.log('Left after',Date.now()-pressed,'ms, with the time of the automation');
await wait(4000);
assert.ok(!snapshot().some(node=>node.label==='No se pudo completar el retoque.'));

// The same object, until the end.
await erase();
await find('Guardar copia');
await tap('Deshacer');
await find('Rehacer');
await tap('Rehacer');
await find('Guardar copia');
await tap('Ver original');
await find('Antes');
await tap('Ver retoque');
await tap('Cerrar');
await tap('Descartar');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
