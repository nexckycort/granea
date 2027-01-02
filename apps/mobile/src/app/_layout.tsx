import { DevelopProvider } from '../camera/develop-provider';
import { DialogRoot, Toasts } from '../components/ui/dialog';
import { NexoErrorBoundary, NexoProvider } from '@nexckycort/nexo/react';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ScreenFlash } from '../camera/screen-flash';
import { ToastAnnouncer } from '../components/ui/toast';
import { Txt, s } from '../components/ui/ui';
import { CrashScreen } from '../diagnostics/crash-screen';
import { nexo } from '../diagnostics/nexo';
import { EditingProvider, useEditing } from '../editor/editing-provider';
import { ExportQueueProvider } from '../export/export-queue-provider';
import { LanguageProvider, useTranslation } from '../i18n/language-provider';
import { ImportSheet } from '../import/import-sheet';
import { IncomingPhotos } from '../import/incoming-photos';
import { ImportsProvider } from '../import/imports-provider';
import { BrowserProvider } from '../library/browser-provider';
import { CatalogProvider, useCatalog } from '../library/catalog-provider';
import { PresetSheet } from '../presets/preset-sheet';
import { PresetDraftProvider } from '../presets/preset-draft-provider';
import { UpdateNotice } from '../settings/update-notice';
import { C } from '../theme/theme';
import { WidgetBridge } from '../widget/widget-bridge';
export const unstable_settings = { initialRouteName: 'index' };
function Navigation() {
  const { readOnly } = useCatalog();
  const { origin } = useEditing();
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
              // Neither can it follow a slide while it travels from its thumbnail, so then the screen itself stays still.
              ...(name === 'editor' && { contentStyle: { backgroundColor: origin ? 'transparent' : C.bg } }),
              animation: name === 'editor' ? (origin ? 'none' : 'slide_from_right') : name === 'import' ? 'fade' : 'default',
            }}
          />
        ))}
      </Stack>
      <Toasts />
      <ToastAnnouncer />
      <ImportSheet />
      <IncomingPhotos />
      <WidgetBridge />
      <UpdateNotice />
      <PresetSheet />
      <ScreenFlash />
    </SafeAreaView>
  );
}
const crash = ({ reset }: { reset: () => void }) => <CrashScreen retry={reset} />;
export default function App() {
  const [fonts, error] = useFonts({
    InstrumentSerif_400Regular_Italic,
    InstrumentSerif_400Regular,
    Inter_400Regular,
    Inter_600SemiBold,
  });
  // The name needs its font, so until it loads this stays as plain as the native splash.
  if (!fonts && !error) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <DialogRoot />
        <CatalogProvider>
          <DevelopProvider>
            <EditingProvider>
              <ImportsProvider>
                <ExportQueueProvider>
                  <PresetDraftProvider>
                    <BrowserProvider>
                      <NexoProvider client={nexo}>
                        {/* Below the library, so a screen that fails cannot interrupt a pending save. */}
                        <NexoErrorBoundary fallback={crash}>
                          <Navigation />
                        </NexoErrorBoundary>
                      </NexoProvider>
                    </BrowserProvider>
                  </PresetDraftProvider>
                </ExportQueueProvider>
              </ImportsProvider>
            </EditingProvider>
          </DevelopProvider>
        </CatalogProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
