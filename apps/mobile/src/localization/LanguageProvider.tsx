import { createContext, use, type ReactNode } from 'react';
import { useLocales } from 'expo-localization';
import { getLanguage, translators, type Language } from './copy';

const LanguageContext = createContext<Language>('en');

export function LanguageProvider(props: { children: ReactNode }) {
  const language = getLanguage(useLocales());
  return <LanguageContext value={language}>{props.children}</LanguageContext>;
}

export function useLanguage() {
  return use(LanguageContext);
}

export function useTranslation() {
  return translators[useLanguage()];
}
