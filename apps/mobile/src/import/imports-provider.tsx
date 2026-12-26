import { useRequiredContext } from '../lib/use-required-context';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { createContext, useRef, useState, type ReactNode } from 'react';
import { requireOptionalNativeModule } from 'expo';
import { getDocumentAsync } from 'expo-document-picker';
import { showDialog } from '../components/ui/dialog';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { failureActions, requireCamera } from '../lib/permissions';
import type { ImportItem } from '../library/storage';
import type { ReceivedPhoto } from './incoming';
import {reportError} from '../lib/report-error';
type Source = 'recent' | 'photos' | 'google' | 'camera';
/** `received` marks photos sent by another app, which open on their own once imported. */
export type PendingItem = ImportItem & Partial<Pick<ReceivedPhoto, 'received'>>;
function useImportsState() {
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const { importBlocked } = useCatalog();
  const [importMenu, setImportMenu] = useState(false);
  const [pending, setPending] = useState<PendingItem[]>([]);
  const picking = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const queued = useRef<Source | null>(null);
  function choose(source: Source) {
    queued.current = source;
    setImportMenu(false);
  }
  function menuDismissed() {
    const source = queued.current;
    queued.current = null;
    if (source) void pick(source);
  }
  async function pick(source: Source) {
    if (picking.current || importBlocked()) return;
    picking.current = true;
    setPickerOpen(true);
    try {
      if (source === 'camera') {
        await requireCamera();
        const r = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 1,
          base64: false,
        });
        const takenAt = Date.now();
        if (!r.canceled)
          confirm(
            r.assets.map((a) => ({
              uri: a.uri,
              name: a.fileName ?? undefined,
              width: a.width,
              height: a.height,
              takenAt,
            })),
          );
      } else if (source === 'google') {
        const google = requireOptionalNativeModule<{pickPhotos?(): Promise<ImportItem[] | null>}>('GraneaIncoming');
        const items = await google?.pickPhotos?.();
        if (items == null) showDialog(t('Google Fotos'), t('Google Fotos no está disponible en este dispositivo.'));
        else confirm(items);
      } else if (source === 'recent') {
        const result = await getDocumentAsync({ type: 'image/*', multiple: true, copyToCacheDirectory: true });
        if (!result.canceled) confirm(result.assets.map(({ uri, name }) => ({ uri, name })));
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
      reportError('import', e);
      showDialog(t('No se pudieron importar fotos'), err(e), failureActions(e, t));
    } finally {
      picking.current = false;
      setPickerOpen(false);
    }
  }
  function confirm(items: PendingItem[]) {
    if (!items.length) return;
    setPending(items);
    router.push('/import');
  }
  return { pending, setPending, pickerOpen, confirm, importMenu, setImportMenu, choose, menuDismissed };
}
const Context = createContext<ReturnType<typeof useImportsState> | null>(null);
export function useImports() {
  return useRequiredContext(Context, 'ImportsProvider');
}
export function ImportsProvider({ children }: { children: ReactNode }) {
  const value = useImportsState();
  return <Context value={value}>{children}</Context>;
}
