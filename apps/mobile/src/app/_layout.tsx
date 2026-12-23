import { DialogRoot } from '../components/ui/dialog';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ToastRoot } from '../components/ui/toast';
import { Txt, s } from '../components/ui/ui';
import { EditingProvider } from '../editor/editing-provider';
import { ExportQueueProvider } from '../export/export-queue-provider';
import { LanguageProvider, useTranslation } from '../i18n/language-provider';
import { ImportSheet } from '../import/import-sheet';
import { IncomingPhotos } from '../import/incoming-photos';
import { ImportsProvider } from '../import/imports-provider';
import { BrowserProvider } from '../library/browser-provider';
import { CatalogProvider, useCatalog } from '../library/catalog-provider';
import { PresetSheet } from '../presets/preset-sheet';
import { PresetDraftProvider } from '../presets/preset-draft-provider';
import { C } from '../theme/theme';
export const unstable_settings = { initialRouteName: 'index' };
function Navigation() {
  const { readOnly } = useCatalog();
  const t = useTranslation();
  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      {readOnly && (
        <Txt
          size={12}
          color={C.muted}
          style={{ textAlign: 'center', padding: 6 }}
        >
          {t('Biblioteca en solo lectura: los cambios no se guardarán.')}
        </Txt>
      )}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        {['editor', 'import', 'export', 'collage', 'layout-grid', 'booth'].map((name) => (
          <Stack.Screen
            key={name}
            name={name}
            options={{
              gestureEnabled: false,
              // On Android a covered screen leaves the window, and every Skia canvas in it goes blank before
              // the editor arrives. A transparent presentation keeps the library attached behind it.
              ...(name === 'editor' && Platform.OS === 'android' && { presentation: 'containedTransparentModal' as const }),
              // The editor photo has its own Android surface, which cannot fade with the screen.
              animation: name === 'editor' ? 'slide_from_right' : name === 'import' ? 'fade' : 'default',
            }}
          />
        ))}
      </Stack>
      <ToastRoot />
      <ImportSheet />
      <IncomingPhotos />
      <PresetSheet />
    </SafeAreaView>
  );
}
export default function App() {
  const [fonts, error] = useFonts({
    InstrumentSerif_400Regular_Italic,
    InstrumentSerif_400Regular,
    Inter_400Regular,
    Inter_600SemiBold,
  });
  if (!fonts && !error)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator color={C.sand} />
      </View>
    );
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <DialogRoot />
        <CatalogProvider>
          <EditingProvider>
            <ImportsProvider>
              <ExportQueueProvider>
                <PresetDraftProvider>
                  <BrowserProvider>
                    <Navigation />
                  </BrowserProvider>
                </PresetDraftProvider>
              </ExportQueueProvider>
            </ImportsProvider>
          </EditingProvider>
        </CatalogProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
