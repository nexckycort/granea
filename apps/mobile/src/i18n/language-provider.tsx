import { createContext, use, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useLocales } from 'expo-localization';
import { loadLanguageChoice } from '../library/storage';
import { getLanguage, translators, type Language } from './copy';
import { languageChoice } from './language-choice';

const LanguageContext = createContext<Language>('en');

export const useLanguageChoice = () => useSyncExternalStore(languageChoice.subscribe, languageChoice.get);

export function LanguageProvider(props: { children: ReactNode }) {
  const system = getLanguage(useLocales());
  const choice = useLanguageChoice();
  useEffect(() => { void loadLanguageChoice(); }, []);
  // Waits for the saved choice, so the app never starts in one language and jumps to another.
  if (!choice) return null;
  return <LanguageContext value={choice === 'system' ? system : choice}>{props.children}</LanguageContext>;
}

export function useLanguage() {
  return use(LanguageContext);
}

export function useTranslation() {
  return translators[useLanguage()];
}
