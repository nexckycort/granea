import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {parseCube,validateCube} from '../src/presets/cube-lut';
import {layerPasses,validateLayers} from '../src/layers/layers';

const identity='TITLE "Identity"\nLUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1';

test('parse and restore a bounded .cube table in red-fastest order',()=>{
 const lut=parseCube(identity);
 assert.equal(lut.edge,2);
 assert.deepEqual(Array.from(atob(lut.data)).slice(4,8).map(value=>value.charCodeAt(0)),[255,0,0,255]);
 assert.deepEqual(validateCube(JSON.parse(JSON.stringify(lut))),lut);
 assert.throws(()=>parseCube(identity.replace('SIZE 2','SIZE 64')));
 assert.throws(()=>parseCube(identity.replace('1 1 1','')));
 const layers=validateLayers([{id:'LUT',type:'cube-lut',lut,intensity:50,amount:80,enabled:true}]);
 assert.deepEqual(layerPasses(layers,4,4),[{kind:'lut',lut,strength:40}]);
});
