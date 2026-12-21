import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {checkExportSignal,copyTile,exportTiles,photoExportPlan} from '../src/export/export-plan';
import {freshEdit} from '../src/editor/model';

test('export plans preserve a 12 MP source and bound a 48 MP source at 4K',()=>{
 const edit=freshEdit();
 assert.deepEqual(photoExportPlan(4000,3000,edit,'Original'),{width:4000,height:3000});
 assert.deepEqual(photoExportPlan(8000,6000,edit,'4K'),{width:3840,height:2880});
 assert.throws(()=>photoExportPlan(8000,6000,edit,'Original'),/límite de memoria/);
 assert.deepEqual(photoExportPlan(6000,4000,edit,'Original'),{width:6000,height:4000});
 const tiles=[...exportTiles(6000,4000)];
 assert.equal(tiles.reduce((area,tile)=>area+tile.width*tile.height,0),24_000_000);
 assert.deepEqual(tiles.at(-1),{x:4096,y:2048,width:1904,height:1952});
});

test('export cancellation is checked before allocating another tile or photo',()=>{
 const controller=new AbortController();
 assert.doesNotThrow(()=>checkExportSignal(controller.signal));
 controller.abort();
 assert.throws(()=>checkExportSignal(controller.signal),/cancelada/);
});

test('tiles are copied row by row into the full image',()=>{
 const image=new Uint8Array(4*3*4);
 const tile={x:2,y:1,width:2,height:2};
 const pixels=Uint8Array.from({length:2*2*4},(_,index)=>index+1);
 copyTile(image,4,tile,pixels);
 assert.deepEqual([...image.subarray((1*4+2)*4,(1*4+4)*4)],[1,2,3,4,5,6,7,8]);
 assert.deepEqual([...image.subarray((2*4+2)*4,(2*4+4)*4)],[9,10,11,12,13,14,15,16]);
 assert.equal(image.subarray(0,(1*4+2)*4).some(Boolean),false);
});
