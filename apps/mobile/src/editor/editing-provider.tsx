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
  const [session, change] = useState<{current:string|null;initialPanel?:Panel;editorVersion:number}>({current:null,editorVersion:0});
  const {current,initialPanel,editorVersion}=session;
  const setCurrent=(current:string|null)=>change(s=>({...s,current,initialPanel:undefined}));
  const setInitialPanel=(initialPanel?:Panel)=>change(s=>({...s,initialPanel}));
  const setEditorVersion=(update:(version:number)=>number)=>change(s=>({...s,editorVersion:update(s.editorVersion)}));
  const [clipboard,copy]=useState<{kind:'empty'}|{kind:'edit';edit:Edit}>({kind:'empty'});
  const copiedEdit=clipboard.kind==='edit'?clipboard.edit:null;
  const setCopiedEdit=(edit:Edit)=>copy({kind:'edit',edit});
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
  const active = current === null ? undefined : db.photos.find((p) => p.id === current);
  const openPhoto = (id: string, panel?: Panel) => {
    change(s=>({current:id,initialPanel:panel,editorVersion:s.editorVersion+1}));
    router.navigate('/editor');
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
