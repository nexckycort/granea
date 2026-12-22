import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { type Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { ImportScreen } from '../import/import-screens';
import { useImports } from '../import/imports-provider';
import { useBrowser } from '../library/browser-provider';
import { useCatalog } from '../library/catalog-provider';
import { importOne, type ImportItem } from '../library/storage';
import { discardDeveloped, keepNegative } from '../raw/raw-files';
export function ImportFlow() {
  const { pending, setPending, setImportMenu } = useImports();
  const { setDB, update, importBlocked } = useCatalog();
  const { browser } = useBrowser();
  const { album } = browser;
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const [progress, setProgress] = useState(0);
  const [imported, setImported] = useState(0);
  const cancelImport = useRef(false);
  const [screen, setScreen] = useState<
    'importConfirm' | 'importing' | 'importDone'
  >('importConfirm');
  // RAW copies are large, so the ones that will not be imported go right away.
  const discardPending = useCallback(() => {
    for (const item of pending) discardDeveloped(item.uri);
  }, [pending]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (screen === 'importConfirm') discardPending();
        if (screen !== 'importing') return false;
        cancelImport.current = true;
        return true;
      });
      return () => sub.remove();
    }, [screen, discardPending]),
  );
  if (!pending.length && screen === 'importConfirm')
    return <Redirect href="/" />;
  async function performImport(items: ImportItem[] = pending) {
    if (!items.length || importBlocked()) return;
    update({ onboarded: true });
    setProgress(0);
    setScreen('importing');
    cancelImport.current = false;
    const results: Photo[] = [];
    const failures: string[] = [];
    let withoutNegative = 0;
    for (const item of items) {
      if (cancelImport.current) break;
      try {
        const p = await importOne(item, t);
        results.push(album ? { ...p, albumId: album } : p);
        // The photo is already safe, so losing the negative must not count as a failed import.
        await keepNegative(item.uri, p).catch(() => withoutNegative++);
      } catch (e) {
        failures.push(err(e));
      }
      setProgress((v) => v + 1);
    }
    setDB((d) => ({
      ...d,
      onboarded: true,
      photos: [...results, ...d.photos],
    }));
    for (const item of items) discardDeveloped(item.uri);
    setImported(results.length);
    setPending([]);
    if (failures.length)
      showDialog(
        t('Importación parcial'),
        t(
          failures.length === 1
            ? 'No se pudo abrir {count} foto. {error}'
            : 'No se pudieron abrir {count} fotos. {error}',
          { count: failures.length, error: failures[0] },
        ),
      );
    if (withoutNegative)
      showDialog(
        t('No se guardaron todos los RAW'),
        t('Las fotos se importaron, pero no podrás volver a revelar {count}. Libera espacio e impórtalas de nuevo.', {
          count: withoutNegative,
        }),
      );
    if (results.length) setScreen('importDone');
    else router.back();
  }
  return (
    <ImportScreen
      screen={screen}
      pending={pending}
      progress={progress}
      imported={imported}
      onBack={() => {
        discardPending();
        router.back();
      }}
      onImport={() => performImport()}
      onCancel={() => {
        cancelImport.current = true;
      }}
      onOpenLibrary={() => {
        router.back();
        browser.setTab('Fotos');
      }}
      onImportMore={() => {
        router.back();
        setImportMenu(true);
      }}
    />
  );
}
