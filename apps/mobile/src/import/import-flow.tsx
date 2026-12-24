import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { haptic } from '../components/ui/haptics';
import { dur } from '../components/ui/motion';
import { showToast } from '../components/ui/toast';
import { type Photo } from '../editor/model';
import { hasTranslation } from '../i18n/copy';
import { useTranslation } from '../i18n/language-provider';
import { ImportProgress, shownPhotos } from '../import/import-screens';
import { useImports } from '../import/imports-provider';
import { discardReceived } from './incoming-files';
import { developReceived } from './develop-raw';
import { useEditing } from '../editor/editing-provider';
import { useBrowser } from '../library/browser-provider';
import { useCatalog } from '../library/catalog-provider';
import { importOne } from '../library/storage';
import { discardPicked } from '../lib/picked-files';
import { useLatest } from '../lib/use-latest';
import { discardDeveloped, keepNegative } from '../raw/raw-files';
import {reportError} from '../lib/report-error';
export function ImportFlow() {
  const { pending, setPending } = useImports();
  const { setDB, update, importBlocked } = useCatalog();
  const { browser } = useBrowser();
  const { openPhoto } = useEditing();
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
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
    const results: Photo[] = [];
    const failures: string[] = [];
    const sources: string[] = [];
    let withoutNegative = 0;
    for (const [index, item] of items.entries()) {
      if (controller.signal.aborted) break;
      try {
        const source = item.received === 'raw' ? await developReceived(item, controller.signal) : item;
        if (!source) break;
        sources.push(source.uri);
        const p = await importOne(source, t);
        results.push(album ? { ...p, albumId: album } : p);
        // The photo is already safe, so losing the negative must not count as a failed import.
        await keepNegative(source.uri, p).catch(() => withoutNegative++);
        // Freed one by one, so a long import never needs room for every photo twice. The screen shows the first ones.
        if (index >= shownPhotos) discardPicked(item.uri);
      } catch (e) {
        reportError('import', e);
        // A damaged file sent by another app fails with the technical text of the decoder.
        const known = !item.received || (e instanceof Error && hasTranslation(e.message));
        failures.push(known ? err(e) : t('No se pudo abrir la imagen.'));
      }
      setProgress(results.length + failures.length);
    }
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
