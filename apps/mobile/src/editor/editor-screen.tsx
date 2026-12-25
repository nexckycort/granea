import { Redirect, router, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { haptic } from '../components/ui/haptics';
import { Txt } from '../components/ui/ui';
import { useEditing } from '../editor/editing-provider';
import { Editor } from '../editor/editor';
import { Backdrop, useFlight } from '../editor/flight';
import { libraryCovered } from '../editor/library-cover';
import { useExportQueue } from '../export/export-queue-provider';
import { useArrived } from '../lib/use-arrived';
import { useCatalog } from '../library/catalog-provider';
import { usePresetDraft } from '../presets/preset-draft-provider';
import { C } from '../theme/theme';
/** Hides the library while the editor covers it, and shows it before the editor starts to leave. */
function useCoverLibrary(active: boolean) {
  const navigation = useNavigation();
  useEffect(() => {
    if (Platform.OS !== 'android' || !active) return undefined;
    const reveal = () => libraryCovered.set(false);
    const ended = navigation.addListener('transitionEnd' as never, ((event: { data: { closing: boolean } }) => {
      if (!event.data.closing) libraryCovered.set(true);
    }) as never);
    const removed = navigation.addListener('beforeRemove' as never, reveal as never);
    return () => { ended(); removed(); reveal(); };
  }, [navigation, active]);
}
export function EditorScreen() {
  const { db, update, savePhoto, toggleFavorite } = useCatalog();
  const settings = db.settings;
  const {
    active,
    editorVersion,
    initialPanel,
    copiedEdit,
    setCopiedEdit,
    faces,
    depths,
    origin,
  } = useEditing();
  const arrived = useArrived();
  const { flight, landed, leave, progress } = useFlight(origin, active?.thumb ?? active?.preview);
  // The flight covers the library by itself when the photo lands.
  useCoverLibrary(!flight);
  const { showExport } = useExportQueue();
  const { saveRecipe } = usePresetDraft();
  if (!active) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1 }}>
      <Backdrop progress={progress} />
      {settings.info && (
        <Txt
          size={11}
          color={C.muted}
          style={{ textAlign: 'center', paddingVertical: 3 }}
        >
          {active.name} · {active.width} × {active.height}
        </Txt>
      )}
      <Editor
        key={active.id + editorVersion}
        arrived={arrived && landed}
        flight={flight}
        photo={active}
        recipes={db.recipes}
        onRecipes={(recipes) => update({ recipes })}
        initialPanel={initialPanel}
        onSave={savePhoto}
        onBack={() => leave(() => router.back())}
        onExport={(p) => showExport([p.id], p)}
        onRecipe={(edit) => saveRecipe(edit, active.preview)}
        onHistory={(p) => {
          savePhoto(p);
          router.push('/history');
        }}
        onFavorite={() => toggleFavorite(active.id)}
        copied={copiedEdit}
        onCopy={(edit) => {
          setCopiedEdit(edit);
          haptic('success');
        }}
        depths={depths}
        onFace={faces.request}
        faceFailed={faces.failed.has(active.id)}
      />
    </View>
  );
}
