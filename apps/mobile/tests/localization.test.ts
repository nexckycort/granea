import { expect, test } from 'bun:test';
import { getLanguage, historyLabel, translators } from '../src/localization/copy.ts';

test('choose the first supported language and default to English', () => {
  expect(getLanguage([{ languageCode: 'fr' }, { languageCode: 'es' }])).toBe('es');
  expect(getLanguage([{ languageCode: 'en' }, { languageCode: 'es' }])).toBe('en');
  expect(getLanguage([{ languageCode: null }])).toBe('en');
});

test('translate count messages and keep custom recipe names in saved history', () => {
  expect(translators.en('{count} foto importada', { count: 1 })).toBe('1 photo imported');
  expect(translators.es('{count} fotos importadas', { count: 2 })).toBe('2 fotos importadas');
  expect(historyLabel('Restaurar · Receta · Luz', translators.en)).toBe('Restore · Preset · Luz');
  expect(historyLabel('Preset · Luz', translators.es)).toBe('Preset · Luz');
  expect(historyLabel('Restaurar · Curvas', translators.en)).toBe('Restore · Curves');
});
