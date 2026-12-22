import { useRequiredContext } from '../lib/use-required-context';
import { createContext, useState, type ReactNode } from 'react';
import { type Edit } from '../editor/model';
function usePresetDraftState() {
  const [draft, setDraft] = useState<{kind:'idle'}|{kind:'naming';edit:Edit}>({kind:'idle'});
  const recipeDraft = draft.kind==='naming'?draft.edit:null;
  const dismissDraft = () => setDraft({kind:'idle'});
  function saveRecipe(edit: Edit) {
    setDraft({kind:'naming',edit:{ ...edit, composition: undefined }});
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
