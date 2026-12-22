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
  const [phase, transition] = useState<
    | { screen: 'importConfirm' }
    | { screen: 'importing'; progress: number }
    | { screen: 'importDone'; imported: number }
  >({ screen: 'importConfirm' });
  const { screen } = phase;
  const progress = phase.screen === 'importing' ? phase.progress : 0;
  const imported = phase.screen === 'importDone' ? phase.imported : 0;
  const job = useRef<AbortController | null>(null);
  // RAW copies are large, so the ones that will not be imported go right away.
  const discardPending = useCallback(() => {
    for (const item of pending) discardDeveloped(item.uri);
  }, [pending]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (screen === 'importConfirm') discardPending();
        if (screen !== 'importing') return false;
        job.current?.abort();
        return true;
      });
      return () => sub.remove();
    }, [screen, discardPending]),
  );
  if (!pending.length && screen === 'importConfirm')
    return <Redirect href="/" />;
  async function performImport(items: ImportItem[] = pending) {
    if (job.current || !items.length || importBlocked()) return;
    update({ onboarded: true });
    const controller = new AbortController();
    job.current = controller;
    transition({ screen: 'importing', progress: 0 });
    const results: Photo[] = [];
    const failures: string[] = [];
    let withoutNegative = 0;
    for (const item of items) {
      if (controller.signal.aborted) break;
      try {
        const p = await importOne(item, t);
        results.push(album ? { ...p, albumId: album } : p);
        // The photo is already safe, so losing the negative must not count as a failed import.
        await keepNegative(item.uri, p).catch(() => withoutNegative++);
      } catch (e) {
        failures.push(err(e));
      }
      transition({ screen: 'importing', progress: results.length + failures.length });
    }
    setDB((d) => ({
      ...d,
      onboarded: true,
      photos: [...results, ...d.photos],
    }));
    for (const item of items) discardDeveloped(item.uri);
    job.current = null;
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
    if (results.length) transition({ screen: 'importDone', imported: results.length });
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
        job.current?.abort();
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
