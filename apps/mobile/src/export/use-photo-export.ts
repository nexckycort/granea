import { useReducer, useRef } from 'react';
import type { Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { exportState, savedResult, type ExportResult } from './export-state';
import { exportBatch } from './export-batch';
import { exportMotionGif } from './export-motion-gif';

export function usePhotoExport() {
  const { db, buzz } = useCatalog();
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const [state, dispatch] = useReducer(exportState, { kind: 'idle' });
  const result = state.kind === 'finished' ? state.result : null;
  const exportBusy = state.kind === 'running';
  const exportProgress = state.kind === 'running' ? state.progress : 0;
  const exportJob = useRef<AbortController | null>(null);
  async function exportPhotos(photos: Photo[], share = false, gif = false) {
    if (exportJob.current) return;
    const job = new AbortController();
    exportJob.current = job;
    dispatch({ type: 'start' });
    let outcome: ExportResult | null = null;
    const onProgress = (value: number) => {
      if (!job.signal.aborted) dispatch({ type: 'progress', value });
    };
    try {
      const opts = db.settings;
      const signature = opts.signature;
      if (gif && photos.length === 1) {
        await exportMotionGif(
          photos[0],
          { ...opts, signature: signature ?? photos[0].cameraLook?.signature },
          t('Compartir foto animada'),
          job.signal,
          onProgress,
        );
        return;
      }
      const done = await exportBatch({
        photos,
        settings: opts,
        share,
        shareTitle: t('Compartir foto'),
        signal: job.signal,
        onProgress,
      });
      outcome = savedResult(job.signal, share, done);
      if (outcome) buzz();
    } catch (error) {
      if (!job.signal.aborted) outcome = { error: err(error) };
    } finally {
      exportJob.current = null;
      dispatch({ type: 'finish', result: outcome });
    }
  }
  return { exportPhotos, exportBusy, exportProgress, exportJob, result, close: () => dispatch({ type: 'close' }) };
}
