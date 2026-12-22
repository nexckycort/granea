import { useRequiredContext } from '../lib/use-required-context';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { createContext, useRef, useState, type ReactNode } from 'react';
import { showDialog } from '../components/ui/dialog';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import type { ImportItem } from '../library/storage';
function useImportsState() {
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const { importBlocked } = useCatalog();
  const [importMenu, setImportMenu] = useState(false);
  const [pending, setPending] = useState<ImportItem[]>([]);
  const picking = useRef(false);
  async function pick(source: 'device' | 'camera') {
    setImportMenu(false);
    if (picking.current || importBlocked()) return;
    picking.current = true;
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted)
          throw new Error(
            'Permite el acceso a la cámara en los ajustes del dispositivo.',
          );
        const r = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 1,
          base64: false,
        });
        if (!r.canceled)
          confirm(
            r.assets.map((a) => ({
              uri: a.uri,
              name: a.fileName ?? undefined,
              width: a.width,
              height: a.height,
            })),
          );
      } else {
        const r = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          orderedSelection: true,
          quality: 1,
          selectionLimit: 0,
        });
        if (!r.canceled)
          confirm(
            r.assets.map((a) => ({
              uri: a.uri,
              name: a.fileName ?? undefined,
              width: a.width,
              height: a.height,
            })),
          );
      }
    } catch (e) {
      showDialog(t('No se pudieron importar fotos'), err(e));
    } finally {
      picking.current = false;
    }
  }
  function confirm(items: ImportItem[]) {
    if (!items.length) return;
    setPending(items);
    router.push('/import');
  }
  return { pending, setPending, importMenu, setImportMenu, pick };
}
const Context = createContext<ReturnType<typeof useImportsState> | null>(null);
export function useImports() {
  return useRequiredContext(Context, 'ImportsProvider');
}
export function ImportsProvider({ children }: { children: ReactNode }) {
  const value = useImportsState();
  return <Context value={value}>{children}</Context>;
}
