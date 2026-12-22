import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit,type Photo} from '../src/editor/model';
import type {Project} from '../src/creative/layout';
import {decodeDraft,draft,restoreDraft} from '../src/creative/project-codec';

const photo:Photo={id:'a',name:'sample',uri:'private-original.jpg',preview:'private-preview.jpg',width:400,height:600,created:0,history:[],favorite:false,edit:freshEdit()};
const pair={...photo,id:'b'},sticker={...photo,id:'c'};
const project:Project={photo,pair,format:'4:5',horizontal:8,vertical:12,paper:'#ffffff',layers:[
 {kind:'sticker',photo:sticker,x:10,y:20,size:100,rotation:90,round:true},
 {kind:'text',text:'Rio',font:'Serif',effect:'Contorno',ink:'#fa1234',x:80,y:15,size:22,rotation:-10},
]};
const saved=draft(project,'  Album  ');
test('creative projects reopen with current photos, layer order and geometry, without stored paths',()=>{
 const raw=JSON.stringify(saved);
 assert.ok(!raw.includes('private-'));
 const data=decodeDraft(raw);
 assert.equal(data.name,'Album');
 const current={...photo,preview:'new.jpg'};
 const photos=new Map([current,pair,sticker].map(p=>[p.id,p]));
 assert.deepEqual(restoreDraft(data,photos),{...project,photo:current});
 for(const id of photos.keys()){
  const remaining=new Map(photos);
  remaining.delete(id);
  assert.equal(restoreDraft(data,remaining),undefined);
 }
});
test('a damaged or unsupported project never silently drops a layer',()=>{
 for(const patch of [{version:2},{name:''},{photo:{}},{pair:null},{horizontal:-1},{vertical:36},{paper:'red'},{format:'bad'},
  {layers:Array(7).fill(saved.layers[0])},{layers:[{...saved.layers[0],photo:sticker}]},
  ...[{size:37},{font:'Arial'},{rotation:181},{x:null},{effect:'glow'},{text:'x'.repeat(97)}].map(change=>({layers:[{...saved.layers[1],...change}]}))]){
  assert.throws(()=>decodeDraft(JSON.stringify({...saved,...patch})));
 }
 assert.throws(()=>decodeDraft('{'));
});
