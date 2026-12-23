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
async function find(label,selected=false){
 const end=Date.now()+18000;
 do{
  const nodes=snapshot();
  assert.ok(!nodes.some(n=>n.label==='Reintentar cámara'||n.label?.includes('Camera is not active')),'Camera startup error');
  const node=nodes.find(n=>n.label===label&&n.enabled&&(!selected||n.selected));
  if(node)return node;
  await wait(250);
 }while(Date.now()<end);
 throw new Error('Expected enabled control: '+label);
}
async function tap(label){run('press','@'+(await find(label)).ref);}
export const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea';
run('open',appId);
export {run,find,tap,snapshot,wait};

export async function openPhoto(label){
 const tile=await find(label);
 run('press','@'+tile.ref);
 await find('Exportar');
}
