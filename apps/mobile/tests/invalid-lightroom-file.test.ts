import {expect,test} from 'bun:test';
import {parseLightroomPreset} from '../src/presets/lightroom-file';
import {InvalidPresetError,invalidPreset} from '../src/presets/lightroom-xml';

test('unrelated files are validation failures with the translated message',()=>{
 for(const text of ['not a preset','<x:xmpmeta></x:xmpmeta>']){
  expect(()=>parseLightroomPreset(text)).toThrow(InvalidPresetError);
  expect(()=>parseLightroomPreset(text)).toThrow(invalidPreset);
 }
});
