import { RawImport } from './raw-import';
import { Platform, ScrollView } from 'react-native';
import { Camera, ImageIcon, History, Flower2 } from "lucide-react-native";
import { Group, Row, Sheet, Txt } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { useImports } from '../import/imports-provider';
export function ImportSheet() {
  const t = useTranslation();
  const { importMenu, setImportMenu, choose, menuDismissed } = useImports();
  return (
    <Sheet
      visible={importMenu}
      title={t('Importar fotos')}
      onClose={() => setImportMenu(false)}
      onDismiss={menuDismissed}
    >
      <ScrollView contentContainerStyle={{gap:12}}>
      <Group>
        <Row title={t('Recientes')} subtitle={t('Archivos del dispositivo')} icon={History} onPress={() => choose('recent')} />
        <Row title={t('Fotos')} subtitle={t('Galería y álbumes')} divider={Platform.OS === 'android'} icon={ImageIcon} onPress={() => choose('photos')} />
        {Platform.OS === 'android' && <Row title={t('Google Fotos')} divider={false} icon={Flower2} onPress={() => choose('google')} />}
      </Group>
      <Group>
        <Row
          title={t('Hacer una foto')}
          icon={Camera}
          onPress={() => choose('camera')}
          divider={false}
        />
      </Group>
      {importMenu && <RawImport />}
      {Platform.OS === 'android' && <Txt size={13}>{t('También puedes abrir una foto en tu galería, tocar Compartir y elegir Granea.')}</Txt>}
      </ScrollView>
    </Sheet>
  );
}
