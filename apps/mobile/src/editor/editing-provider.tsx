import { useRequiredContext } from '../lib/use-required-context';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { Origin } from './flight';
import {
  createContext,
  useCallback,
  useState,
  type ReactNode,
} from 'react';
import { type Panel } from '../editor/editor-categories';
import { type Edit } from '../editor/model';
import { useCatalog } from '../library/catalog-provider';
import { createPhotoFinder } from '../library/find-photo';
import { useFaceScans } from '../makeup/use-face-scans';
import { useDepthScans } from '../lens/use-depth-scans';
function useEditingState() {
  const { db, setDB } = useCatalog();
  const [session, change] = useState<{current:string|null;origin?:Origin;initialPanel?:Panel;editorVersion:number}>({current:null,editorVersion:0});
  const {current,origin,initialPanel,editorVersion}=session;
  const reduced = useReducedMotion();
  // Only Android keeps the library attached behind the editor, where the photo can take off from it.
  const flies = Platform.OS === 'android' && !reduced;
  const setCurrent=(current:string|null)=>change(s=>({...s,current,origin:undefined,initialPanel:undefined}));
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
  const depths = useDepthScans(
    db.photos,
    // Versions of a photo share its file, so they share the map too.
    useCallback(
      (uri, depth) =>
        setDB((d) => ({
          ...d,
          photos: d.photos.map((p) => (p.uri === uri ? { ...p, depth } : p)),
        })),
      [setDB],
    ),
  );
  const [find] = useState(createPhotoFinder);
  const active = current === null ? undefined : find(db.photos, current);
  const openPhoto = (id: string, panel?: Panel, from?: Origin) => {
    change(s=>({current:id,origin:flies?from:undefined,initialPanel:panel,editorVersion:s.editorVersion+1}));
    router.navigate('/editor');
  };
  return {
    active,
    openPhoto,
    origin,
    setCurrent,
    initialPanel,
    setInitialPanel,
    editorVersion,
    setEditorVersion,
    copiedEdit,
    setCopiedEdit,
    faces,
    depths,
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
