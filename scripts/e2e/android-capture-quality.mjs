// Spanish QA library, at least two distinct, non-private night shots. Start on Fotos.
import assert from 'node:assert/strict';
import {findStill,run,tap,wait} from './device.mjs';
import {disposeScreens,screen} from './screen.mjs';

function difference(a,b){
 assert.equal(a.width,b.width);
 assert.equal(a.height,b.height);
 let total=0,count=0;
 for(let y=Math.floor(a.height*.25);y<a.height*.75;y+=4){
  for(let x=Math.floor(a.width*.15);x<a.width*.85;x+=4){
   const i=(y*a.width+x)*4;
   for(let channel=i;channel<i+3;channel++){
    total+=Math.abs(a.pixels[channel]-b.pixels[channel]);
    count++;
   }
  }
 }
 return total/count;
}

try{
 await tap('Cámara');
 await tap('Fotos tomadas');
 await findStill('Compartir…');
 await wait(2000);
 const first=screen();
 const left=String(Math.round(first.width*.15)),right=String(Math.round(first.width*.85)),row=String(Math.round(first.height*.5));
 run('swipe',right,row,left,row,'300');
 await wait(1800);
 const second=screen();
 assert.ok(difference(first,second)>5,'Use two distinct captures');
 run('swipe',left,row,right,row,'300');
 await wait(2000);
 assert.ok(difference(first,screen())<2,'Returning to a capture must restore the same detail');
 await findStill('Guardar');
 await tap('Volver');
}finally{disposeScreens();}
