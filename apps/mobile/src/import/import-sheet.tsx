import { router } from 'expo-router';
import {
  Camera,
  Folder,
  FolderOpen,
  ImageIcon,
  Images,
} from 'lucide-react-native';
import { Group, Row, Sheet } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { useImports } from '../import/imports-provider';
export function ImportSheet() {
  const t = useTranslation();
  const { importMenu, setImportMenu, pick, demo } = useImports();
  return (
    <Sheet
      visible={importMenu}
      title={t('Importar fotos')}
      onClose={() => setImportMenu(false)}
    >
      <Group>
        <Row
          title={t('Desde el dispositivo')}
          icon={ImageIcon}
          onPress={() => pick('device')}
        />
        <Row
          title={t('Desde un álbum')}
          icon={Folder}
          onPress={() => pick('album')}
        />
        <Row
          title={t('Desde archivos')}
          icon={FolderOpen}
          onPress={() => pick('files')}
        />
        <Row
          title={t('Cámaras analógicas')}
          icon={Camera}
          onPress={() => {
            setImportMenu(false);
            router.push('/camera');
          }}
        />
        <Row
          title={t('Hacer una foto')}
          icon={Camera}
          onPress={() => pick('camera')}
        />
        <Row
          title={t('Fotos de ejemplo')}
          icon={Images}
          onPress={() => {
            setImportMenu(false);
            void demo();
          }}
          divider={false}
        />
      </Group>
    </Sheet>
  );
}
