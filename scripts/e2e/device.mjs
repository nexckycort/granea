// Run on an unlocked, onboarded Spanish QA device with camera permission.
// AGENT_DEVICE must point to the CLI already bound to that device.
// Set GRANEA_PACKAGE to run against an isolated copy of the app.
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const cli=process.env.AGENT_DEVICE;
assert.ok(cli,'Set AGENT_DEVICE to the bound CLI');
const run=(...args)=>execFileSync(cli,args,{encoding:'utf8',timeout:30000,maxBuffer:4000000});
const snapshot=()=>JSON.parse(run('snapshot','-i','--json')).data.nodes;
export const labels=()=>snapshot().map(node=>node.label??'');
async function find(label,selected=false){
 const end=Date.now()+18000;
 do{
  const nodes=snapshot();
  assert.ok(!nodes.some(n=>n.label==='Reintentar cámara'||n.label?.includes('Camera is not active')),'Camera startup error');
  const node=nodes.find(n=>n.label===label&&n.enabled&&(!selected||n.selected||n.checked));
  if(node)return node;
  await wait(250);
 }while(Date.now()<end);
 throw new Error('Expected enabled control: '+label);
}
/** Coordinates are only good once the screen that holds the control has stopped sliding in. */
export async function findStill(label){
 for(let last=await find(label);;){
  await wait(300);
  const node=await find(label);
  if(node.rect.x===last.rect.x&&node.rect.y===last.rect.y)return node;
  last=node;
 }
}
async function tap(label){
 for(let attempt=0;;attempt++){
  const {ref}=await find(label);
  try{return run('press','@'+ref);}
  // The CLI refuses to press a control that is still moving, and says so. Nothing was pressed then.
  catch(error){if(attempt===2||!String(error.stderr).includes('Not dispatched'))throw error;}
 }
}
export const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea';
run('open',appId);
export {run,find,tap,snapshot,wait};

export async function openPhoto(label){
 const tile=await find(label);
 run('press','@'+tile.ref);
 await find('Guardar');
}

export async function openTool(label,endX){
 if(!snapshot().some(node=>node.label===label)){
  const {x,y,width,height}=(await find('Efectos')).rect;
  const row=String(Math.round(y+height/2));
  run('swipe',String(Math.round(x+width/2)),row,String(endX),row);
 }
 await tap(label);
}

// Android appends the current accessibility value to a dial or menu label.
export async function tapWithValue(label){
 const current=snapshot().find(node=>node.label?.startsWith(label+', '));
 await tap(current?.label??label);
}

export async function searchCamera(query){
 await tap('Cámara');
 await find('Capturar foto');
 await tap('Explorar cámaras');
 const input=await find('Buscar filtros');
 run('press','@'+input.ref);
 run('type',query);
}

// The header only reports pending work and failures. Completed shots stay in the bottom gallery.
export async function waitForDevelopment(){
 await find('Capturar foto');
 await wait(500);
 const deadline=Date.now()+18000;
 while(Date.now()<deadline){
  const visible=labels();
  assert.ok(!visible.some(label=>label.startsWith('Sin revelar:')));
  if(!visible.some(label=>label.startsWith('Fotos en revelado:'))){
   assert.ok(!visible.includes('Abrir última foto'));
   await find('Fotos tomadas');
   return;
  }
  await wait(250);
 }
 throw new Error('Photo still developing');
}
