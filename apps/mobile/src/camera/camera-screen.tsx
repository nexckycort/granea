import { router } from 'expo-router';
import { makeNegative } from '../camera/analog-camera';
import { AnalogCameraScreen } from '../camera/analog-camera-screen';
import { useEditing } from '../editor/editing-provider';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { importOne } from '../library/storage';
export function CameraScreen() {
  const t = useTranslation();
  const { setDB, importBlocked } = useCatalog();
  const { openPhoto } = useEditing();
  return (
    <AnalogCameraScreen
      back={() => router.back()}
      onCapture={async (asset, look) => {
        if (importBlocked()) return;
        const imported = await importOne(
          {
            uri: asset.uri,
            name: asset.fileName ?? undefined,
            width: asset.width,
            height: asset.height,
          },
          t,
        );
        const negative = makeNegative(imported, look);
        setDB((value) => ({ ...value, photos: [negative, ...value.photos] }));
        openPhoto(negative.id, undefined, 'replace');
      }}
    />
  );
}
