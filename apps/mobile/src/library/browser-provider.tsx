import { useRequiredContext } from '../lib/use-required-context';
import { createContext, type ReactNode } from 'react';
import { useLibraryBrowser } from '../library/use-library-browser';
function useBrowserState() {
  const browser = useLibraryBrowser();
  return { browser };
}
const Context = createContext<ReturnType<typeof useBrowserState> | null>(null);
export function useBrowser() {
  return useRequiredContext(Context, 'BrowserProvider');
}
export function BrowserProvider({ children }: { children: ReactNode }) {
  const value = useBrowserState();
  return <Context value={value}>{children}</Context>;
}
