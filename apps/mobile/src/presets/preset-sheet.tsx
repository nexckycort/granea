import { NameSheet } from '../components/name-sheet';
import { useEditing } from '../editor/editing-provider';
import { uid, type Recipe } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { recipeThumbnail } from '../library/storage';
import { usePresetDraft } from '../presets/preset-draft-provider';
export function PresetSheet() {
  const t = useTranslation();
  const { setDB, buzz } = useCatalog();
  const { active } = useEditing();
  const { recipeDraft, setRecipeDraft } = usePresetDraft();
  if (!recipeDraft) return null;
  return (
    <NameSheet
      title={t('Guardar preset')}
      placeholder={t('Nombre del preset')}
      onClose={() => setRecipeDraft(null)}
      onSave={(name) => {
        const recipe: Recipe = {
          id: uid(),
          name,
          description: 'Preset personalizado',
          edit: recipeDraft,
        };
        setDB((d) => ({ ...d, recipes: [recipe, ...d.recipes] }));
        setRecipeDraft(null);
        if (active)
          recipeThumbnail(active.preview)
            .then((image) =>
              setDB((d) => ({
                ...d,
                recipes: d.recipes.map((r) =>
                  r.id === recipe.id ? { ...r, image } : r,
                ),
              })),
            )
            .catch(() => {});
        buzz();
      }}
    />
  );
}
