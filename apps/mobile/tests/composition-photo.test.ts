import {expect,test} from 'bun:test';
import {localPhoto,routedPhotos,withSource} from '../src/collage/photo-source';
import {addStep} from '../src/editor/model';

const image={uri:'original',preview:'small',sourceWidth:2048,sourceHeight:1536,zoom:1.5,horizontal:.4,vertical:-.2};
const first=localPhoto(image);
const second=localPhoto({...image,uri:'other'});
test('layout uses selection order and ignores stale or malformed routes',()=>{
 expect(routedPhotos([first,second],JSON.stringify([second.id,'gone',first.id]))).toEqual([second,first]);
 for(const bad of ['not json','[42]','{}'])expect(routedPhotos([first],bad)).toEqual([]);
});
test('editing a duplicate preserves its crop, the first copy and library source',()=>{
 const saved=addStep(first,{...first.edit,filter:'N200',intensity:65},'Estilos');
 const original=withSource(saved,'render1',image);
 const edited=addStep(localPhoto(original),{...saved.edit,contrast:25},'Luz');
 const result=withSource(edited,'render2',original);
 expect(result).toMatchObject({...image,preview:'render2'});
 expect(localPhoto(result).edit).toEqual({...saved.edit,contrast:25});
 expect(localPhoto(original)).toBe(saved);
 expect(saved.edit.contrast).toBe(0);
 expect(result.source?.preview).toBe('small');
 expect(result.source?.uri).toBe('original');
});
