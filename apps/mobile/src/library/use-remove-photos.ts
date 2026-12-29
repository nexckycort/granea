import {showDialog} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from './catalog-provider';
import {restorePhotos,takePhotos} from './remove-photos';

export function useRemovePhotos(){
  const {db,setDB}=useCatalog();
  const t=useTranslation();
  // Files stay on disk until the sweep of the next launch, so undoing only puts the records back.
  function remove(ids: string[]) {
    const targets = new Set(ids);
    const removed = takePhotos(db.photos, targets);
    setDB((d) => ({ ...d, photos: d.photos.filter((p) => !targets.has(p.id)) }));
    showToast(
      t(removed.length === 1 ? 'Foto eliminada' : '{count} fotos eliminadas', { count: removed.length }),
      {
        text: t('Deshacer'),
        onPress: () => setDB((d) => ({ ...d, photos: restorePhotos(d.photos, removed) })),
      },
    );
  }
  return function confirmRemoval(ids: string[], onRemoved?: () => void) {
    const single = ids.length === 1;
    showDialog(
      single ? t('¿Eliminar esta foto?') : t('Eliminar fotos'),
      single
        ? t('La foto y sus ediciones se eliminarán de Granea. Las copias guardadas en tu galería se conservarán.')
        : t('Se eliminarán {count} proyectos de Granea. Las fotos originales se conservarán.', { count: ids.length }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        { text: t('Eliminar'), style: 'destructive', onPress: () => {
          remove(ids);
          onRemoved?.();
        } },
      ],
    );
  };
}
