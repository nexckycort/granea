import { RawImport } from './raw-import';
import { ScrollView } from 'react-native';
import { Camera, ImageIcon } from "lucide-react-native";
import { Group, Row, Sheet } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { useImports } from '../import/imports-provider';
export function ImportSheet() {
  const t = useTranslation();
  const { importMenu, setImportMenu, pick } = useImports();
  return (
    <Sheet
      visible={importMenu}
      title={t('Importar fotos')}
      onClose={() => setImportMenu(false)}
    >
      <ScrollView contentContainerStyle={{gap:12}}>
      <Group>
        <Row
          title={t('Desde el dispositivo')}
          icon={ImageIcon}
          onPress={() => pick('device')}
        />
        <Row
          title={t('Hacer una foto')}
          icon={Camera}
          onPress={() => pick('camera')}
          divider={false}
        />
      </Group>
      {importMenu && <RawImport />}
      </ScrollView>
    </Sheet>
  );
}
