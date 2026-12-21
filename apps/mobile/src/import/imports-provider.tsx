import { useRequiredContext } from '../lib/use-required-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { createContext, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { demoItems, type ImportItem } from '../library/storage';
function useImportsState() {
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const { markOnboard, importBlocked } = useCatalog();
  const [importMenu, setImportMenu] = useState(false);
  const [pending, setPending] = useState<ImportItem[]>([]);
  const [busyDemo, setBusyDemo] = useState(false);
  async function pick(source: string) {
    setImportMenu(false);
    if (importBlocked()) return;
    try {
      if (source === 'files') {
        const r = await DocumentPicker.getDocumentAsync({
          type: 'image/*',
          multiple: true,
          copyToCacheDirectory: true,
        });
        if (!r.canceled)
          confirm(r.assets.map((a) => ({ uri: a.uri, name: a.name })));
      } else if (source === 'camera') {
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
      Alert.alert(t('No se pudieron importar fotos'), err(e));
    }
  }
  function confirm(items: ImportItem[]) {
    if (!items.length) return;
    setPending(items);
    router.push('/import');
  }
  async function demo() {
    if (busyDemo) return;
    setBusyDemo(true);
    try {
      markOnboard();
      confirm(await demoItems(t));
    } catch (e) {
      Alert.alert(t('Fotos de ejemplo'), err(e));
    } finally {
      setBusyDemo(false);
    }
  }
  return { pending, setPending, importMenu, setImportMenu, pick, demo };
}
const Context = createContext<ReturnType<typeof useImportsState> | null>(null);
export function useImports() {
  return useRequiredContext(Context, 'ImportsProvider');
}
export function ImportsProvider({ children }: { children: ReactNode }) {
  const value = useImportsState();
  return <Context value={value}>{children}</Context>;
}
