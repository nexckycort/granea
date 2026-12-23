import {completeWelcome} from './library-session';
import { useRequiredContext } from '../lib/use-required-context';
import { createContext, useEffect, type ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptic, setHapticsEnabled } from '../components/ui/haptics';
import { Brand } from '../components/ui/ui';
import { type Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { type Library } from '../library/storage';
import { useLibrary } from '../library/use-library';
import { C } from '../theme/theme';
function useCatalogState() {
  const t = useTranslation();
  const { db, setDB, commit, loaded, readOnly, entry } = useLibrary(t);
  const update = (delta: Partial<Library>) =>
    setDB((d) => ({ ...d, ...delta }));
  const markOnboard = () => {
    setDB(completeWelcome);
  };
  const { haptics } = db.settings;
  useEffect(() => setHapticsEnabled(haptics), [haptics]);
  function savePhoto(photo: Photo) {
    setDB((d) => ({
      ...d,
      photos: d.photos.map((p) =>
        p.id === photo.id
          ? { ...photo, preview: p.preview, thumb: p.thumb, favorite: p.favorite, albumId: p.albumId, face: p.face, takenAt: p.takenAt }
          : p,
      ),
    }));
  }
  const toggleFavorite = (id: string) => {
    haptic('tap');
    setDB((d) => ({
      ...d,
      photos: d.photos.map((p) =>
        p.id === id ? { ...p, favorite: !p.favorite } : p,
      ),
    }));
  };
  function importBlocked() {
    if (readOnly)
      showDialog(
        t('No se pudo leer la biblioteca'),
        t(
          'Tus datos se conservan. Los cambios no se guardarán hasta que se pueda leer la biblioteca.',
        ),
      );
    return readOnly;
  }
  return {
    db,
    setDB,
    commit,
    loaded,
    readOnly,
    update,
    entry,
    markOnboard,
    savePhoto,
    toggleFavorite,
    importBlocked,
  };
}
const Context = createContext<ReturnType<typeof useCatalogState> | null>(null);
export function useCatalog() {
  return useRequiredContext(Context, 'CatalogProvider');
}
export function CatalogProvider({ children }: { children: ReactNode }) {
  const value = useCatalogState();
  const { loaded } = value;
  if (!loaded)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: C.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Brand size={51} />
        <ActivityIndicator color={C.sand} style={{ marginTop: 20 }} />
      </SafeAreaView>
    );
  return <Context value={value}>{children}</Context>;
}
