import { useRequiredContext } from '../lib/use-required-context';
import { createContext, type ReactNode } from 'react';
import { useLibraryBrowser } from '../library/use-library-browser';
const Context = createContext<{ browser: ReturnType<typeof useLibraryBrowser> } | null>(null);
export function useBrowser() {
  return useRequiredContext(Context, 'BrowserProvider');
}
export function BrowserProvider({ children }: { children: ReactNode }) {
  const browser = useLibraryBrowser();
  return <Context value={{ browser }}>{children}</Context>;
}
