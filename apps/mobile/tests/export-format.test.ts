import {expect,test} from 'bun:test';
import {availableFormat,exportFormats,fileType,formatSize} from '../src/export/export-format';
import {gainMapEdit,sameShape} from '../src/export/gain-map-edit';
import {freshEdit} from '../src/editor/model';

test('every format has its own extension, MIME type and type identifier',()=>{
 expect(exportFormats(true).map(fileType)).toEqual([
  {extension:'.jpg',mimeType:'image/jpeg',UTI:'public.jpeg'},
  {extension:'.heic',mimeType:'image/heic',UTI:'public.heic'},
  {extension:'.png',mimeType:'image/png',UTI:'public.png'},
 ]);
});

test('HEIF is offered only where it can be encoded and a saved choice falls back to JPEG',()=>{
 expect(exportFormats(false)).toEqual(['JPEG','PNG']);
 expect(availableFormat('HEIF',false)).toBe('JPEG');
 expect(availableFormat('HEIF',true)).toBe('HEIF');
 expect(availableFormat('PNG',false)).toBe('PNG');
});

test('HEIF sizes are even and other formats keep every pixel',()=>{
 expect(formatSize('HEIF',{width:4001,height:3000})).toEqual({width:4000,height:3000});
 expect(formatSize('HEIF',{width:1,height:3})).toEqual({width:2,height:2});
 expect(formatSize('JPEG',{width:4001,height:3001})).toEqual({width:4001,height:3001});
});

test('a gain map follows the geometry of the photo and nothing else',()=>{
 const geometry={crop:'4:5',rotation:90,flip:true,straighten:3,perspective:-4};
 expect(gainMapEdit({...freshEdit(),...geometry,exposure:20,temperature:-10})).toEqual({...freshEdit(),...geometry});
 expect(gainMapEdit({...freshEdit(),filter:'leica-std'})).toEqual(freshEdit());
});

test('edits that make the gain map wrong are exported without HDR',()=>{
 const layer={id:'a',type:'gaussian-blur' as const,amount:50,intensity:100,enabled:true};
 for(const change of [
  {exposure:26},{contrast:-40},{saturation:-100},{filter:'BW1',intensity:100},{fade:5},{grain:10},{vignette:10},{blur:5},{sharpness:10},
  {curves:{...freshEdit().curves,RGB:[0,.3,.5,.75,1]}},
  {hsl:{...freshEdit().hsl,Azul:[0,-50,0] as [number,number,number]}},
  {mask:{type:'Radial' as const,x:.5,y:.5,radius:.3,exposure:10,contrast:0,saturation:0,invert:false}},
  {layers:[layer]},
  {points:[{x:.5,y:.5,radius:.2,temperature:0,exposure:10,saturation:0,contrast:0}]},
  {stamp:{text:'a',date:'',position:'Bottom right' as const,light:true}},
 ])expect(gainMapEdit({...freshEdit(),...change})).toBeNull();
 expect(gainMapEdit({...freshEdit(),layers:[{...layer,enabled:false}],points:[]})).toEqual(freshEdit());
});

test('a gain map with another orientation is rejected',()=>{
 expect(sameShape({width:1008,height:756},{width:4032,height:3024})).toBe(true);
 expect(sameShape({width:1008,height:567},{width:4080,height:2296})).toBe(true);
 expect(sameShape({width:756,height:1008},{width:4032,height:3024})).toBe(false);
});

test('exports use the right type and size, recover from missing encoders and never call an SDR file HDR',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/export-formats.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
},30000);
