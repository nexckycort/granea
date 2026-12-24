import type { Language } from './copy';

/** What the user picked in Preferences. `system` follows the phone, or its own language setting for Granea. */
export type LanguageChoice = 'system' | Language;

export function decodeLanguageChoice(value: unknown): LanguageChoice {
  return value === 'en' || value === 'es' ? value : 'system';
}

/** Shared, so restoring a backup changes the language of every open screen. Undefined until it has been read. */
let choice: LanguageChoice | undefined;
const listeners = new Set<() => void>();

export const languageChoice = {
  get: () => choice,
  set: (next: LanguageChoice) => {
    choice = next;
    for (const listener of listeners) listener();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
