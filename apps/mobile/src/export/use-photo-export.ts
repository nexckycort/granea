import { useRef, useState } from 'react';
import type { Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import type { ExportResult } from './export-result';
import { exportBatch } from './export-batch';
import { exportMotionGif } from './export-motion-gif';

export function usePhotoExport() {
  const { db, buzz } = useCatalog();
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const [result, setResult] = useState<ExportResult | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const exportJob = useRef<AbortController | null>(null);
  async function exportPhotos(photos: Photo[], share = false, gif = false) {
    if (exportJob.current) return;
    const job = new AbortController();
    exportJob.current = job;
    setExportBusy(true);
    setExportProgress(0);
    try {
      const opts = db.settings;
      const signature = opts.signature;
      if (gif && photos.length === 1) {
        await exportMotionGif(
          photos[0],
          { ...opts, signature: signature ?? photos[0].cameraLook?.signature },
          t('Compartir foto animada'),
          job.signal,
          setExportProgress,
        );
        return;
      }
      const done = await exportBatch({
        photos,
        settings: opts,
        share,
        shareTitle: t('Compartir foto'),
        signal: job.signal,
        onProgress: setExportProgress,
      });
      if (!share) {
        buzz();
        setResult({ count: done });
      }
    } catch (error) {
      if (!job.signal.aborted) setResult({ error: err(error) });
    } finally {
      exportJob.current = null;
      setExportBusy(false);
    }
  }
  return { exportPhotos, exportBusy, exportProgress, exportJob, result, close: () => setResult(null) };
}
