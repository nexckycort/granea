import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {createDialogs} from '../src/components/ui/dialog-store';

test('Back over a batch sheet never deletes, repeated taps cannot consume the next dialog', () => {
  const dialogs = createDialogs();
  const sheet = Symbol();
  const close = dialogs.mount(sheet);
  let deleted = 0;
  const action = {text:'Eliminar', onPress:()=>{ deleted++; }};
  dialogs.show('Eliminar fotos', undefined, [{text:'Cancelar',style:'cancel'}, action]);
  dialogs.show('Aviso');
  assert.equal(dialogs.current(), undefined);
  const first = dialogs.current(sheet);
  assert.ok(first);
  dialogs.cancel(first);
  dialogs.finish(first, action);
  assert.equal(deleted, 0);
  close();
  assert.equal(dialogs.current()?.title, 'Aviso');
});

test('confirmation runs exactly once', () => {
  const dialogs = createDialogs();
  let count = 0;
  dialogs.show('Confirmar', undefined, [{text:'Sí', onPress:()=>{ count++; }}]);
  const current = dialogs.current();
  assert.ok(current);
  dialogs.finish(current, current.actions[0]);
  dialogs.finish(current, current.actions[0]);
  assert.equal(count, 1);
});
