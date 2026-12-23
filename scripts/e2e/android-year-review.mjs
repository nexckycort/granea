// Spanish QA library. First import two photos from the picker, made with make-dated-photo.mjs and copied to the phone:
//  node scripts/e2e/make-dated-photo.mjs granea-2019-a.jpg "2019:07:14 18:30:05"
//  node scripts/e2e/make-dated-photo.mjs granea-2019-b.jpg "2019:03:02 09:00:00"
// Set GRANEA_YEAR and GRANEA_PAGES to use other photos. Saves two sets of pages to the gallery.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap,wait} from './device.mjs';

const year=process.env.GRANEA_YEAR??'2019',pages=Number(process.env.GRANEA_PAGES??4);
// Unlike `snapshot`, this includes plain text such as the confirmation message.
const labels=()=>JSON.parse(run('snapshot','--json')).data.nodes.map(node=>node.label??'');
async function until(what,check){
 for(const end=Date.now()+90_000;Date.now()<end;await wait(400)){
  const found=labels().find(check);
  if(found)return found;
 }
 throw new Error('Expected '+what);
}
const isYear=label=>label.startsWith(year+' · ');

await tap('Herramientas');
await tap('Recuerdos');
await until('the shortcut to the review',label=>/^Tu \d{4} en fotos/.test(label));
await tap('Tu año');
// The year comes from the photos and not from the day they were imported.
const chip=await until(year+' among the years',isYear);
await tap(chip);
await until('the cover',label=>label.includes(year)&&label.includes('Tu año en fotos'));

for(const format of ['Historia 9:16','Publicación 3:4']){
 await tap(format);
 await tap(`Guardar ${pages} páginas`);
 await until('the saved pages',label=>label===pages+' páginas guardadas');
 await tap('Listo');
 await find(`Guardar ${pages} páginas`);
}

// Removing the only photo of a month removes its page, and the automatic selection can come back.
await tap('Página siguiente');
const print=snapshot().find(node=>/^granea-2019|\.jpe?g$/i.test(node.label??'')&&node.enabled);
assert.ok(print,'A photo on the page of the month');
run('press','@'+print.ref);
await tap('Quitar de la página');
await find(`Guardar ${pages-1} páginas`);
// Below the page on small screens.
const {x,y,width,height}=(await find('Publicación 3:4')).rect;
const middle=String(Math.round(x+width/2));
run('swipe',middle,String(Math.round(y+height/2)),middle,'60');
await tap('Restablecer selección');
await find(`Guardar ${pages} páginas`);

// Photos keep their date after a restart.
run('close',process.env.GRANEA_PACKAGE??'cc.evuo.granea');
run('open',process.env.GRANEA_PACKAGE??'cc.evuo.granea');
await tap('Herramientas');
await tap('Recuerdos');
await tap('Tu año');
await until(year+' after a restart',isYear);
await tap('Volver');
await tap('Fotos');
await find('Continuar');
console.log('Year in review of '+year+' saved in both formats from capture dates, edited and kept after a restart');
