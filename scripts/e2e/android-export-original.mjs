// Exports a photo of 50 MP or so at original size and checks the size of the copy in the gallery.
// Start on an onboarded Spanish QA library with gallery permission, original size and JPEG.
// GRANEA_JPEG is a JPEG on this computer, GRANEA_SIZE its upright size (6144x8192), and GRANEA_LIMIT_MP the limit of
// the phone: 65 with 6 GB of memory or more, 36 otherwise. ANDROID_SERIAL selects the phone for adb.
// Leaves the photo and its copy in the gallery, and one photo in the test library.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {appId,find,snapshot,tap,wait} from './device.mjs';

const photo=process.env.GRANEA_JPEG;
assert.match(photo??'',/[.]jpe?g$/i,'Set GRANEA_JPEG to a JPEG file');
const [width,height]=(process.env.GRANEA_SIZE??'').split('x').map(Number);
assert.ok(width&&height,'Set GRANEA_SIZE to the size of the photo');
const limit=Number(process.env.GRANEA_LIMIT_MP??65)*1e6;
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:60000});
const images='content://media/external/images/media';
/** Newest entry of the gallery that matches, or undefined. */
function newest(where){
 const rows=adb('shell',`content query --uri ${images} --projection _id:width:height --where "${where}" --sort "_id DESC"`);
 const row=/_id=(\d+), width=(\d+), height=(\d+)/.exec(rows);
 return row?{id:Number(row[1]),width:Number(row[2]),height:Number(row[3])}:undefined;
}
async function until(read,error){
 for(const end=Date.now()+90000;Date.now()<end;await wait(500)){
  const value=read();
  if(value)return value;
 }
 throw new Error(error);
}
const name=`e2e-original-${Date.now()}.jpg`;
adb('push',photo,'/sdcard/Pictures/'+name);
adb('shell','am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file:///sdcard/Pictures/'+name);
const source=await until(()=>newest(`_display_name='${name}'`),'The gallery did not index the photo');
const uri=images+'/'+source.id;
// An open editor would ask before opening the photo.
adb('shell','am','force-stop',appId);
adb('shell','am','start','-a','android.intent.action.SEND','-d',uri,'-t','image/jpeg','--eu','android.intent.extra.STREAM',uri,'--grant-read-uri-permission','-p',appId);
await find('Exportar');
await wait(2000);
const start=Date.now();
await tap('Exportar');
const message=await until(()=>{
 const labels=snapshot().map(node=>node.label??'');
 assert.ok(!labels.some(text=>text.startsWith('No se pudo exportar')),'Export failed');
 return labels.find(text=>text.startsWith('Exportación completada'));
},'Export did not finish');
console.log('exported in',Date.now()-start,'ms:',message);
const reduced=width*height>limit;
assert.equal(message.includes('Se redujo a'),reduced,'The dialog tells when the copy is smaller');
const copy=await until(()=>newest(`_id>${source.id} AND _display_name LIKE 'granea-%'`),'The copy is not in the gallery');
console.log('copy',copy.width,'x',copy.height);
if(reduced){
 assert.ok(copy.width*copy.height<=limit&&copy.width*copy.height>limit*.99);
 assert.ok(Math.abs(copy.width/copy.height/(width/height)-1)<.01);
}else assert.deepEqual([copy.width,copy.height],[width,height]);
await tap('Listo');
await find('Exportar');
console.log('ok');
