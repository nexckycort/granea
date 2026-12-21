import { useRequiredContext } from '../lib/use-required-context';
import { router } from 'expo-router';
import {
  createContext,
  useCallback,
  useState,
  type ReactNode,
} from 'react';
import { type Panel } from '../editor/editor';
import { type Edit } from '../editor/model';
import { useCatalog } from '../library/catalog-provider';
import { useFaceScans } from '../makeup/use-face-scans';
function useEditingState() {
  const { db, setDB, buzz } = useCatalog();
  const [current, setCurrent] = useState<string | null>(null);
  const [initialPanel, setInitialPanel] = useState<Panel>();
  const [editorVersion, setEditorVersion] = useState(0);
  const [copiedEdit, setCopiedEdit] = useState<Edit | null>(null);
  const faces = useFaceScans(
    db.photos,
    useCallback(
      (id, face) =>
        setDB((d) => ({
          ...d,
          photos: d.photos.map((p) => (p.id === id ? { ...p, face } : p)),
        })),
      [setDB],
    ),
  );
  const active = db.photos.find((p) => p.id === current);
  const openPhoto = (
    id: string,
    panel?: Panel,
    mode: 'push' | 'replace' = 'push',
  ) => {
    setCurrent(id);
    setInitialPanel(panel);
    setEditorVersion((v) => v + 1);
    router[mode]('/editor');
    buzz();
  };
  return {
    active,
    openPhoto,
    setCurrent,
    initialPanel,
    setInitialPanel,
    editorVersion,
    setEditorVersion,
    copiedEdit,
    setCopiedEdit,
    faces,
  };
}
const Context = createContext<ReturnType<typeof useEditingState> | null>(null);
export function useEditing() {
  return useRequiredContext(Context, 'EditingProvider');
}
export function EditingProvider({ children }: { children: ReactNode }) {
  const value = useEditingState();
  return <Context value={value}>{children}</Context>;
}
