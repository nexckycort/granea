import {describe,expect,test} from 'bun:test';
import {freshEdit,type Photo} from '../src/editor/model';
import {restorePhotos,takePhotos} from '../src/library/remove-photos';

const photo=(id:string):Photo=>({id,name:id,preview:id,uri:id,width:1,height:1,created:0,edit:freshEdit(),history:[]} as unknown as Photo);

describe('removing photos',()=>{
 const library=['a','b','c','d'].map(photo);
 const ids=(photos:Photo[])=>photos.map(item=>item.id).join('');
 test('undo puts photos back in place',()=>{
  const targets=new Set(['b','d']);
  const removed=takePhotos(library,targets);
  const left=library.filter(item=>!targets.has(item.id));
  expect(ids(restorePhotos(left,removed))).toBe('abcd');
 });
 test('undo after other changes neither duplicates nor loses photos',()=>{
  const removed=takePhotos(library,new Set(['c','d']));
  expect(ids(restorePhotos([],removed))).toBe('cd');
  expect(ids(restorePhotos(library,removed))).toBe('abcd');
 });
});
