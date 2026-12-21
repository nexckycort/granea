import { useRequiredContext } from '../lib/use-required-context';
import { createContext, useState, type ReactNode } from 'react';
import { type Edit } from '../editor/model';
function usePresetDraftState() {
  const [recipeDraft, setRecipeDraft] = useState<Edit | null>(null);
  function saveRecipe(edit: Edit) {
    setRecipeDraft({ ...edit, composition: undefined });
  }
  return { recipeDraft, setRecipeDraft, saveRecipe };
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
