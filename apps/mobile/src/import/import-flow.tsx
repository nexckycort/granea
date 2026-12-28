import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { haptic } from '../components/ui/haptics';
import { dur } from '../components/ui/motion';
import { showToast } from '../components/ui/toast';
import { useTranslation } from '../i18n/language-provider';
import { ImportProgress, shownPhotos } from '../import/import-screens';
import { useImports } from '../import/imports-provider';
import { discardReceived } from './incoming-files';
import { importPhotos } from './import-photos';
import { useEditing } from '../editor/editing-provider';
import { useBrowser } from '../library/browser-provider';
import { useCatalog } from '../library/catalog-provider';
import { discardPicked } from '../lib/picked-files';
import { useLatest } from '../lib/use-latest';
import { discardDeveloped } from '../raw/raw-files';
export function ImportFlow() {
  const { pending, setPending } = useImports();
  const { setDB, update, importBlocked } = useCatalog();
  const { browser } = useBrowser();
  const { openPhoto } = useEditing();
  const t = useTranslation();
  const [items] = useState(pending);
  const received = items.some((item) => item.received);
  // Photos from another app were not sent to the album that happens to be open.
  const album = received ? null : browser.album;
  const [progress, setProgress] = useState(0);
  const job = useRef<AbortController | null>(null);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        job.current?.abort();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  async function performImport() {
    if (job.current || !items.length) return;
    if (importBlocked()) {
      setPending([]);
      router.back();
      return;
    }
    // A single photo takes a fraction of a second. Leaving at once would only flash this screen.
    const settled = new Promise((resolve) => setTimeout(resolve, 500));
    update({ onboarded: true });
    const controller = new AbortController();
    job.current = controller;
    const { photos: results, failures, sources, withoutNegative } = await importPhotos(items, {
      album,
      signal: controller.signal,
      t,
      shown: shownPhotos,
      onProgress: setProgress,
    });
    setDB((d) => ({
      ...d,
      onboarded: true,
      photos: [...results, ...d.photos],
    }));
    for (const uri of [...items.map((item) => item.uri), ...sources]) discardDeveloped(uri);
    discardPicked(...items.map((item) => item.uri));
    if (received) for (const item of items) discardReceived(item.uri);
    job.current = null;
    setPending([]);
    // The bar needs a moment to reach the end.
    await Promise.all([settled, new Promise((resolve) => setTimeout(resolve, dur.sheet + 60))]);
    if (results.length) {
      browser.setTab('Fotos');
      if (!album) browser.setSection('Recientes');
      if (received) {
        browser.setAlbum(null);
        if (items.length > 1) {
          browser.startSelection();
          browser.setSelected(results.map((photo) => photo.id));
        }
      }
    }
    router.back();
    if (received && items.length === 1 && results[0]) openPhoto(results[0].id);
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
    if (!results.length) return;
    haptic('success');
    showToast(t(results.length === 1 ? '{count} foto importada' : '{count} fotos importadas', { count: results.length }));
  }
  const start = useLatest(performImport);
  useEffect(() => { void start.current(); }, [start]);
  if (!items.length) return <Redirect href="/" />;
  return <ImportProgress items={items} progress={progress} onCancel={() => job.current?.abort()} />;
}
