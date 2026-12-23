import { Settings2 } from 'lucide-react-native';
import { useState } from 'react';
import { Text } from 'react-native';
import { Press } from '../components/ui/press';
import { IconButton } from '../components/ui/ui';
import type { Photo } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { C } from '../theme/theme';
import { ExportPreview, ExportResultDialog } from './export-result';
import { usePhotoExport } from './use-photo-export';

export function QuickExport({ savePhoto, options }: {
  savePhoto: () => Photo;
  options: (photo: Photo) => void;
}) {
  const t = useTranslation();
  const [photo, setPhoto] = useState<Photo>();
  const { exportPhotos, exportBusy, exportJob, result, close } = usePhotoExport();
  const cancel = () => exportJob.current?.abort();
  function save() {
    if (exportJob.current) return;
    const current = savePhoto();
    setPhoto(current);
    void exportPhotos([current]);
  }
  return (
    <>
      <Press accessibilityRole="button" accessibilityLabel={t('Exportar')} onPress={save} scale={0.94} dim={0.6}
        style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text maxFontSizeMultiplier={1.15} style={{ fontFamily: 'InstrumentSerif_400Regular_Italic', fontSize: 23, color: C.paper }}>
          {t('Exportar')}
        </Text>
      </Press>
      <IconButton icon={Settings2} label={t('Ajustes de exportación')} onPress={() => options(savePhoto())} />
      {(exportBusy || result) && (
        <ExportResultDialog result={result} close={result ? close : cancel}
          preview={photo && <ExportPreview photo={photo} />} />
      )}
    </>
  );
}
