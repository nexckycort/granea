import { useRequiredContext } from '../lib/use-required-context';
import { router } from 'expo-router';
import { createContext, useState, type ReactNode } from 'react';
import { useEditing } from '../editor/editing-provider';
import { type Photo } from '../editor/model';
import { useCatalog } from '../library/catalog-provider';
function useExportQueueState() {
  const { savePhoto } = useCatalog();
  const { setInitialPanel } = useEditing();
  const [exportIds, setExportIds] = useState<string[]>([]);
  function showExport(ids: string[], photo?: Photo) {
    if (!ids.length) return;
    if (photo) savePhoto(photo);
    setInitialPanel(undefined);
    setExportIds([...new Set(ids)]);
    router.push('/export');
  }
  return { exportIds, showExport };
}
const Context = createContext<ReturnType<typeof useExportQueueState> | null>(
  null,
);
export function useExportQueue() {
  return useRequiredContext(Context, 'ExportQueueProvider');
}
export function ExportQueueProvider({ children }: { children: ReactNode }) {
  const value = useExportQueueState();
  return <Context value={value}>{children}</Context>;
}
