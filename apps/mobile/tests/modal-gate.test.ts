import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {createModalGate} from '../src/components/ui/modal-gate';

test('a menu opened from a closing sheet waits for its dismissal', () => {
  const gate = createModalGate();
  const sheet = Symbol(), menu = Symbol();
  const close = gate.open(sheet);
  assert.equal(gate.presented(sheet), true);
  close();
  gate.open(menu);
  assert.equal(gate.presented(menu), false);
  gate.closed(sheet);
  assert.equal(gate.presented(menu), true);
});

test('a modal removed from the tree does not block the next one forever', async () => {
  const gate = createModalGate(5);
  const next = Symbol();
  gate.open(Symbol())();
  gate.open(next);
  assert.equal(gate.presented(next), false);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(gate.presented(next), true);
});

test('a dialog over an open sheet appears at once, and a canceled request never appears', () => {
  const gate = createModalGate();
  const sheet = Symbol(), dialog = Symbol(), canceled = Symbol();
  gate.open(sheet);
  const close = gate.open(dialog);
  assert.equal(gate.presented(dialog), true);
  close();
  assert.equal(gate.presented(sheet), true);
  gate.open(canceled)();
  gate.closed(dialog);
  assert.equal(gate.presented(canceled), false);
});
