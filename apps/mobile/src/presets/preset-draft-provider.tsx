import { useRequiredContext } from '../lib/use-required-context';
import { createContext, useState, type ReactNode } from 'react';
import { type Edit } from '../editor/model';
function usePresetDraftState() {
  const [draft, setDraft] = useState<{kind:'idle'}|{kind:'naming';edit:Edit;preview:string}>({kind:'idle'});
  const recipeDraft = draft.kind==='naming'?draft:null;
  const dismissDraft = () => setDraft({kind:'idle'});
  /** Masks, stamps and compositions belong to one photo, so presets leave them out. */
  function saveRecipe(edit: Edit, preview: string) {
    setDraft({kind:'naming',edit:{ ...edit, composition: undefined, stamp: undefined, masks: undefined },preview});
  }
  return { recipeDraft, dismissDraft, saveRecipe };
}
const Context = createContext<ReturnType<typeof usePresetDraftState> | null>(
  null,
);
export function usePresetDraft() {
  return useRequiredContext(Context, 'PresetDraftProvider');
}
export function PresetDraftProvider({ children }: { children: ReactNode }) {
  const value = usePresetDraftState();
  return <Context value={value}>{children}</Context>;
}
