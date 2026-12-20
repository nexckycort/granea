import assert from 'node:assert/strict';
import {test} from 'node:test';
import {checkExportSignal,exportTiles,photoExportPlan} from '../src/exportPlan';
import {freshEdit} from '../src/model';

test('export plans preserve a 12 MP source and bound a 48 MP source at 4K',()=>{
 const edit=freshEdit();
 assert.deepEqual(photoExportPlan(4000,3000,edit,'Original'),{width:4000,height:3000,tiled:false});
 assert.deepEqual(photoExportPlan(8000,6000,edit,'4K'),{width:3840,height:2880,tiled:false});
 assert.throws(()=>photoExportPlan(8000,6000,edit,'Original'),/memory limit/);
 assert.deepEqual(photoExportPlan(6000,4000,edit,'Original'),{width:6000,height:4000,tiled:true});
 const tiles=[...exportTiles(6000,4000)];
 assert.equal(tiles.reduce((area,tile)=>area+tile.width*tile.height,0),24_000_000);
 assert.deepEqual(tiles.at(-1),{x:4096,y:2048,width:1904,height:1952});
});

test('export cancellation is checked before allocating another tile or photo',()=>{
 const controller=new AbortController();
 assert.doesNotThrow(()=>checkExportSignal(controller.signal));
 controller.abort();
 assert.throws(()=>checkExportSignal(controller.signal),/canceled/);
});
