import { Redirect, router, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { haptic } from '../components/ui/haptics';
import { showToast } from '../components/ui/toast';
import { Txt } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { useEditing } from '../editor/editing-provider';
import { Editor } from '../editor/editor';
import { libraryCovered } from '../editor/library-cover';
import { useExportQueue } from '../export/export-queue-provider';
import { useCatalog } from '../library/catalog-provider';
import { usePresetDraft } from '../presets/preset-draft-provider';
import { C } from '../theme/theme';
/** Hides the library while the editor covers it, and shows it before the editor starts to leave. */
function useCoverLibrary() {
  const navigation = useNavigation();
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const reveal = () => libraryCovered.set(false);
    const ended = navigation.addListener('transitionEnd' as never, ((event: { data: { closing: boolean } }) => {
      if (!event.data.closing) libraryCovered.set(true);
    }) as never);
    const removed = navigation.addListener('beforeRemove' as never, reveal as never);
    return () => { ended(); removed(); reveal(); };
  }, [navigation]);
}
export function EditorScreen() {
  useCoverLibrary();
  const { db, update, savePhoto, toggleFavorite } = useCatalog();
  const t = useTranslation();
  const settings = db.settings;
  const {
    active,
    editorVersion,
    initialPanel,
    copiedEdit,
    setCopiedEdit,
    faces,
  } = useEditing();
  const { showExport } = useExportQueue();
  const { saveRecipe } = usePresetDraft();
  if (!active) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1 }}>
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
        photo={active}
        recipes={db.recipes}
        onRecipes={(recipes) => update({ recipes })}
        initialPanel={initialPanel}
        onSave={savePhoto}
        onBack={() => router.back()}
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
          showToast(t('Edición copiada'));
        }}
        onFace={faces.request}
        faceFailed={faces.failed.has(active.id)}
      />
    </View>
  );
}
