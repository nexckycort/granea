import {showToast} from '../components/ui/toast';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from './catalog-provider';
import {restorePhotos,takePhotos} from './remove-photos';

export function useRemovePhotos(){
  const {db,setDB}=useCatalog();
  const t=useTranslation();
  // Files stay on disk until the sweep of the next launch, so undoing only puts the records back.
  return function remove(ids: string[]) {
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
  };
}
