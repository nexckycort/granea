import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
const newRoot='file:///Documents/';

test('version 12 keeps its export settings and version 13 adds HEIF and HDR',()=>{
 const settings={...blank.settings,format:'PNG',quality:80};
 const old=decodeLibrary(JSON.stringify({...blank,version:12,settings}),newRoot);
 assert.equal(old.dropped,0);
 assert.deepEqual(old.library.settings,settings);
 const saved=decodeLibrary(encodeLibrary({...blank,settings:{...blank.settings,format:'HEIF',keepHdr:true}}),newRoot).library.settings;
 assert.equal(saved.format,'HEIF');
 assert.equal(saved.keepHdr,true);
 const damaged=decodeLibrary(JSON.stringify({...blank,settings:{...settings,format:'AVIF',keepHdr:'yes'}}),newRoot).library.settings;
 assert.equal(damaged.format,'JPEG');
 assert.equal(damaged.keepHdr,undefined);
});
