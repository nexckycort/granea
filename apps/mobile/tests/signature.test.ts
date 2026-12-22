import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {charcoal,ivory,signatureBox,signatureInk} from '../src/signature/signature';
import {decodeCameraPreferences} from '../src/camera/analog-camera';

test('signature stays proportional across preview, landscape and portrait exports',()=>{
 for(const [w,h] of [[120,150],[1080,1920],[4032,3024],[6000,4000]]){
  const box=signatureBox(w,h);
  assert.ok(Math.abs(box.width/w-.12)<1e-6);
  assert.ok(Math.abs((box.x+box.width)/w-.96)<1e-6);
  assert.ok(Math.abs((box.y+box.height)/h-.96)<1e-6);
  assert.ok(Math.abs(box.width/box.height-1073/340)<1e-6);
 }
 assert.ok(signatureBox(5000,50).y>=0);
});

test('signature contrasts with the final lower right crop, not the rest of the photograph',()=>{
 const w=1000,h=800,rgba=new Uint8Array(w*h*4);
 const box=signatureBox(w,h);
 for(const background of [0,255]){
  rgba.fill(background);
  for(let y=Math.floor(box.y);y<box.y+box.height;y++)
   rgba.fill(255-background,4*(y*w+Math.floor(box.x)),4*(y*w+Math.ceil(box.x+box.width)));
  assert.equal(signatureInk(rgba,w,h),background===0?charcoal:ivory);
 }
});

test('camera signatures are opt-in and only accept a boolean',()=>{
 assert.ok(!decodeCameraPreferences({}).signature);
 assert.ok(!decodeCameraPreferences({signature:'true'}).signature);
 assert.equal(decodeCameraPreferences({signature:true}).signature,true);
});
