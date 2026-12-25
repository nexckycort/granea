import type { Photo } from '../editor/model';

/**
 * `hdr` counts the photos that kept their HDR, and is present only when that was asked for.
 * `reduced` counts the photos saved smaller than chosen because of the memory of the phone.
 */
type Details = { hdr?: number; reduced?: number };
export type ExportResult = ({ count: number } & Details) | { error: string; retry?: () => void; denied?: boolean };

export type ExportState =
  | { kind: 'idle' }
  | { kind: 'running'; progress: number }
  | { kind: 'finished'; result: ExportResult };

type Action =
  | { type: 'start' }
  | { type: 'progress'; value: number }
  | { type: 'finish'; result: ExportResult | null }
  | { type: 'close' };

export function exportState(state: ExportState, action: Action): ExportState {
  switch (action.type) {
    case 'start': return { kind: 'running', progress: 0 };
    case 'progress': return state.kind === 'running' ? { ...state, progress: action.value } : state;
    case 'finish': return action.result ? { kind: 'finished', result: action.result } : { kind: 'idle' };
    case 'close': return state.kind === 'finished' ? { kind: 'idle' } : state;
  }
}

// A native save can resolve after cancellation, even on the last photo.
export function savedResult(signal: AbortSignal, share: boolean, count: number, { hdr, reduced }: Details = {}): ExportResult | null {
  return signal.aborted || share ? null : { count, ...(hdr === undefined ? {} : { hdr }), ...(reduced ? { reduced } : {}) };
}

/** What a retry still has to save after a batch stops, so photos already in the gallery are not duplicated. */
export function pendingPhotos(photos: Photo[], saved: Photo[]) {
  const ids = new Set(saved.map(photo => photo.id));
  return photos.filter(photo => !ids.has(photo.id));
}
