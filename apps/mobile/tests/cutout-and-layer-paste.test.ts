import {expect,test} from 'bun:test';
import {writeCutout} from '../src/cutout/write-cutout';
import {filmShare,photoShare} from '../src/frames/film-geometry';
import {layerLimit,pasteLayers,validateLayers} from '../src/layers/layers';

test('a cancellation during the final PNG write discards the file before delivery',async()=>{
 const controller=new AbortController();
 let deleted=false;
 const file={uri:'cache/photo.png',exists:true,delete(){deleted=true;},async write(){await Promise.resolve();controller.abort();}};
 await expect(writeCutout(file,new Uint8Array([1]),controller.signal)).rejects.toThrow('Exportación cancelada.');
 expect(deleted).toBe(true);
});

test('completed cutouts keep the PNG for the gallery or library',async()=>{
 const file={uri:'cache/photo.png',exists:true,delete(){throw new Error('unexpected deletion');},write:()=>Promise.resolve()};
 expect(await writeCutout(file,new Uint8Array([1]),new AbortController().signal)).toBe(file.uri);
});

test('pasting keeps a single destination border over copied effects, including at the layer limit',()=>{
 const layers=validateLayers([{id:'a',type:'film-135'}]);
 const clipboard=validateLayers([{id:'b',type:'film-120'},{id:'c',type:'contrast'}]);
 const pasted=pasteLayers(layers,clipboard)!(()=>'fresh');
 expect(pasted.map(layer=>layer.id)).toEqual(['fresh','a']);
 expect(pasted[0]?.type).toBe('contrast');
 expect(filmShare(pasted)).toBe(photoShare('film-135'));
 expect(pasteLayers(layers,layers)).toBeUndefined();
 const full=validateLayers(Array.from({length:layerLimit-1},(_,id)=>({type:'contrast',id:String(id)})));
 expect(pasteLayers([...full,...layers],clipboard)).toBeUndefined();
 expect(pasteLayers([...full.slice(1),...layers],clipboard)!(()=>'fresh')).toHaveLength(layerLimit);
});

test('a legacy clipboard contributes only its outermost border to a bare photo',()=>{
 const clipboard=validateLayers([{id:'a',type:'film-135'},{id:'b',type:'film-120'},{id:'c',type:'contrast'}]);
 let id=0;
 const pasted=pasteLayers([],clipboard)!(()=>String(++id));
 expect(pasted.map(layer=>layer.type)).toEqual(['contrast','film-120']);
 expect(pasted.map(layer=>layer.id)).toEqual(['1','2']);
});
