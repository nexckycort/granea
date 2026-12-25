import { useReducer, useRef } from 'react';
import { haptic } from '../components/ui/haptics';
import type { Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { PermissionError } from '../lib/permission-error';
import { useEditing } from '../editor/editing-provider';
import { useCatalog } from '../library/catalog-provider';
import { askForReview, noteExport } from '../review/review';
import { exportState, pendingPhotos, savedResult, type ExportResult } from './export-state';
import { exportBatch } from './export-batch';
import { photoExportPlan } from './export-plan';
import { exportPixelLimit, keepsHdr } from './photo-encoder';
import { exportMotionGif } from './export-motion-gif';
import {reportError} from '../lib/report-error';

export function usePhotoExport() {
  const { faces } = useEditing();
  const { db } = useCatalog();
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const [state, dispatch] = useReducer(exportState, { kind: 'idle' });
  const result = state.kind === 'finished' ? state.result : null;
  const exportBusy = state.kind === 'running';
  const exportProgress = state.kind === 'running' ? state.progress : 0;
  const exportJob = useRef<AbortController | null>(null);
  async function exportPhotos(photos: Photo[], share = false, gif = false, saved: Photo[] = [], savedHdr = 0) {
    if (exportJob.current) return;
    const job = new AbortController();
    exportJob.current = job;
    dispatch({ type: 'start' });
    const confirmed = [...saved];
    let hdr = savedHdr;
    let outcome: ExportResult | null = null;
    const onProgress = (value: number) => {
      if (!job.signal.aborted) dispatch({ type: 'progress', value });
    };
    try {
      const opts = db.settings;
      const signature = opts.signature;
      if (gif && photos.length === 1) {
        await exportMotionGif(
          await faces.prepare(photos[0]),
          { ...opts, signature: signature ?? photos[0].cameraLook?.signature },
          t('Compartir foto animada'),
          job.signal,
          onProgress,
        );
        return;
      }
      const done = await exportBatch({
        photos,
        prepare: faces.prepare,
        onSaved: (photo, kept) => {
          confirmed.push(photo);
          if (kept) hdr++;
        },
        settings: opts,
        share,
        shareTitle: t('Compartir foto'),
        signal: job.signal,
        onProgress: value => onProgress(value + saved.length),
      });
      outcome = savedResult(job.signal, share, done + saved.length, {
        hdr: keepsHdr(opts) ? hdr : undefined,
        reduced: confirmed.filter(({ width, height, edit }) =>
          photoExportPlan(width, height, edit, opts.size, undefined, exportPixelLimit()).reduced).length,
      });
    } catch (error) {
      reportError('export', error);
      const pending = pendingPhotos(photos, confirmed);
      if (confirmed.length) {
        const names = confirmed.map(photo => photo.name).join(', ');
        outcome = {
          error: `${err(error)}\n${t('Fotos guardadas: {names}', { names })}`,
          denied: error instanceof PermissionError,
          retry: pending.length ? () => void exportPhotos(pending, false, false, confirmed, hdr) : undefined,
        };
      } else if (!job.signal.aborted) outcome = { error: err(error), denied: error instanceof PermissionError };
    } finally {
      exportJob.current = null;
      if (outcome) {
        haptic('error' in outcome ? 'warn' : 'success');
        noteExport('count' in outcome);
      }
      dispatch({ type: 'finish', result: outcome });
    }
  }
  const close = () => {
    dispatch({ type: 'close' });
    if (result && 'count' in result) askForReview();
  };
  return { exportPhotos, exportBusy, exportProgress, exportJob, result, close };
}
