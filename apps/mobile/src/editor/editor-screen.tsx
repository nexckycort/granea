import { Redirect, router } from 'expo-router';
import { View } from 'react-native';
import { Txt } from '../components/ui/ui';
import { useEditing } from '../editor/editing-provider';
import { Editor } from '../editor/editor';
import { useExportQueue } from '../export/export-queue-provider';
import { useCatalog } from '../library/catalog-provider';
import { usePresetDraft } from '../presets/preset-draft-provider';
import { C } from '../theme/theme';
export function EditorScreen() {
  const { db, update, savePhoto, toggleFavorite, buzz } = useCatalog();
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
          buzz();
        }}
        onFace={faces.request}
        faceFailed={faces.failed.has(active.id)}
      />
    </View>
  );
}
