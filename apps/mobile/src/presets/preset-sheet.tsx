import { haptic } from '../components/ui/haptics';
import { showToast } from '../components/ui/toast';
import { NameSheet } from '../components/name-sheet';
import { uid, type Recipe } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { recipeThumbnail } from '../library/storage';
import { usePresetDraft } from '../presets/preset-draft-provider';
export function PresetSheet() {
  const t = useTranslation();
  const { setDB } = useCatalog();
  const { recipeDraft, dismissDraft } = usePresetDraft();
  if (!recipeDraft) return null;
  return (
    <NameSheet
      title={t('Guardar preset')}
      placeholder={t('Nombre del preset')}
      onClose={() => dismissDraft()}
      onSave={(name) => {
        const recipe: Recipe = {
          id: uid(),
          name,
          description: 'Preset personalizado',
          edit: recipeDraft.edit,
        };
        setDB((d) => ({ ...d, recipes: [recipe, ...d.recipes] }));
        dismissDraft();
        recipeThumbnail(recipeDraft.preview)
          .then((image) =>
            setDB((d) => ({
              ...d,
              recipes: d.recipes.map((r) =>
                r.id === recipe.id ? { ...r, image } : r,
              ),
            })),
          )
          .catch(() => {});
        haptic('success');
        showToast(t('Preset guardado'));
      }}
    />
  );
}
