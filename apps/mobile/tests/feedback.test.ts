import {describe,expect,test} from 'bun:test';
import {detent} from '../src/components/ui/detent';
import {createToasts} from '../src/components/ui/toast-store';

describe('slider detent',()=>{
 test('pulls onto the resting value and leaves the rest reachable',()=>{
  expect(detent(2,-100,100,0)).toEqual({value:0,stop:'rest'});
  expect(detent(-2,-100,100,0)).toEqual({value:0,stop:'rest'});
  expect(detent(3,-100,100,0)).toEqual({value:3,stop:null});
 });
 test('does not swallow the first values when the rest is an end of the range',()=>{
  expect(detent(1,0,100,0)).toEqual({value:1,stop:null});
  expect(detent(99,0,100,100)).toEqual({value:99,stop:null});
  expect(detent(0,0,100,0).stop).toBe('min');
  expect(detent(100,0,100,0).stop).toBe('max');
 });
});

describe('toast',()=>{
 test('replaces the previous toast, and an action runs only while its toast is shown',()=>{
  const toasts=createToasts();
  let undone='';
  toasts.show('a',{text:'undo',onPress:()=>{undone+='a';}});
  const first=toasts.current()!;
  toasts.show('b',{text:'undo',onPress:()=>{undone+='b';}});
  toasts.act(first);
  const second=toasts.current()!;
  toasts.act(second);
  toasts.act(second);
  expect(undone).toBe('b');
  expect(toasts.current()).toBeUndefined();
 });
 test('expires, and the timer of a replaced toast does not close the new one',async()=>{
  const toasts=createToasts({brief:40,letter:0,action:40});
  toasts.show('a');
  await Bun.sleep(25);
  toasts.show('b');
  await Bun.sleep(25);
  expect(toasts.current()?.message).toBe('b');
  await Bun.sleep(30);
  expect(toasts.current()).toBeUndefined();
 });
 test('stays longer for a long message or an action, and its owner can take it away',async()=>{
  const toasts=createToasts({brief:10,letter:4,action:80});
  toasts.show('a message of some length');
  await Bun.sleep(40);
  expect(toasts.current()).toBeDefined();
  const dismiss=toasts.show('a',{text:'undo',onPress(){}});
  await Bun.sleep(40);
  expect(toasts.current()?.message).toBe('a');
  toasts.show('b');
  dismiss();
  expect(toasts.current()?.message).toBe('b');
 });
});
