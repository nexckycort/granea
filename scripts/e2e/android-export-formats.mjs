// Exports one photo as HEIF and as Ultra HDR, and checks the files that reached the gallery.
// Import an Ultra HDR photo first, such as the output of make-ultra-hdr.mjs, and give its tile label in GRANEA_PHOTO.
// Use Android 14 or later. Leave the photo without edits or signature. Adds three photos to the gallery.
// ANDROID_SERIAL selects the phone for adb. The export settings end as JPEG without HDR.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

const label=process.env.GRANEA_PHOTO;
assert.ok(label,'Set GRANEA_PHOTO to the label of an Ultra HDR photo');
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',maxBuffer:20_000_000});
const temporary=mkdtempSync(path.join(tmpdir(),'granea-export-'));

function newest(){
 const row=adb('shell',"content query --uri content://media/external/images/media --projection _id:mime_type:width:height:_data --sort '_id DESC'").split('\n')[0];
 const match=/_id=(\d+), mime_type=([^,]+), width=(\d+), height=(\d+), _data=(.+)$/.exec(row.trim());
 assert.ok(match,'The gallery is empty or adb cannot read it');
 return {id:Number(match[1]),type:match[2],width:Number(match[3]),height:Number(match[4]),file:match[5]};
}
const labels=()=>snapshot().map(node=>node.label??'');
async function toggleHdr(on){
 const node=snapshot().filter(item=>item.label==='Conservar HDR').at(-1);
 assert.ok(node,'Conservar HDR is missing. Use Android 14 or later');
 if((node.value==='1'||node.checked===true||node.selected===true)!==on)run('press','@'+node.ref);
 await wait(500);
}
async function save(){
 const before=newest().id;
 await tap('Guardar en el dispositivo');
 const end=Date.now()+90_000;
 while(!labels().some(text=>text.includes('Exportación completada'))){
  assert.ok(!labels().some(text=>text.includes('No se pudo exportar')),'Export failed: '+labels().join(' | '));
  assert.ok(Date.now()<end,'Export did not finish');
  await wait(500);
 }
 const note=labels().join(' ');
 await tap('Listo');
 const photo=newest();
 assert.ok(photo.id>before,'No new photo in the gallery');
 const copy=path.join(temporary,path.basename(photo.file));
 adb('pull',photo.file,copy);
 return {...photo,note,bytes:readFileSync(copy)};
}

try{
 await openPhoto(label);
 await tap('Ajustes de exportación');
 await tap('HEIF');
 const heif=await save();
 assert.equal(heif.type,'image/heic');
 assert.equal(heif.bytes.toString('latin1',4,8),'ftyp');
 assert.ok(!heif.bytes.includes('Exif\0\0'),'HEIF carries metadata');
 console.log('HEIF',heif.width,'x',heif.height,heif.bytes.length,'bytes');

 await tap('JPEG');
 await toggleHdr(true);
 const hdr=await save();
 assert.equal(hdr.type,'image/jpeg');
 assert.ok(hdr.bytes.includes('hdr-gain-map/1.0'),'The JPEG has no gain map');
 assert.match(hdr.note,/HDR conservado/);
 assert.ok(Math.abs(hdr.width-heif.width)<=1&&Math.abs(hdr.height-heif.height)<=1);

 await toggleHdr(false);
 const sdr=await save();
 assert.ok(!sdr.bytes.includes('hdr-gain-map/1.0'),'An SDR export is labelled as HDR');
 assert.doesNotMatch(sdr.note,/HDR conservado/);
 await find('Guardar en el dispositivo');
 console.log('ok');
}finally{rmSync(temporary,{recursive:true,force:true});}
