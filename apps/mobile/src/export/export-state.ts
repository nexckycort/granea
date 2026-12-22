export type ExportResult = { count: number } | { error: string };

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
export function savedResult(signal: AbortSignal, share: boolean, count: number): ExportResult | null {
  return signal.aborted || share ? null : { count };
}
