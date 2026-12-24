import { Redirect, router, useFocusEffect } from 'expo-router';
import { Bookmark, Download, Share2 } from 'lucide-react-native';
import { useCallback } from 'react';
import {
  BackHandler,
  ScrollView,
  View,
} from 'react-native';
import { Button, Group, Header, Row, Txt, s } from '../components/ui/ui';
import type { Photo, Settings } from '../editor/model';
import { availableFormat, formatSize } from './export-format';
import { heifSupported } from './photo-encoder';
import { photoExportPlan } from './export-plan';
import { ExportResultDialog, ExportPreview } from './export-result';
import { usePhotoExport } from './use-photo-export';
import { useExportQueue } from '../export/export-queue-provider';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { usePresetDraft } from '../presets/preset-draft-provider';
import { BatchSignatureControl } from '../signature/signature-ui';
import { ExportConfig } from '../settings/export-config';
import { C } from '../theme/theme';
import {reportError} from '../lib/report-error';
export function ExportScreen() {
  const { db, setDB } = useCatalog();
  const { exportIds } = useExportQueue();
  const { saveRecipe } = usePresetDraft();
  const t = useTranslation();
  const { exportPhotos, exportBusy, exportProgress, exportJob, result, close } = usePhotoExport();
  const opts = db.settings;
  const change = (delta: Partial<Settings>) =>
    setDB(d => ({ ...d, settings: { ...d.settings, ...delta } }));
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!exportJob.current) return false;
        exportJob.current.abort();
        return true;
      });
      return () => sub.remove();
    }, [exportJob]),
  );
  const goBack = () => {
    if (exportJob.current) exportJob.current.abort();
    else router.back();
  };
  if (!exportIds.length) return <Redirect href="/" />;
  const run = (share = false, gif = false) => {
    const ids = new Set(exportIds);
    return exportPhotos(db.photos.filter(photo => ids.has(photo.id)), share, gif);
  };
  const p = db.photos.find((x) => x.id === exportIds[0]);
  function outputSize(photo: Photo) {
    try {
      const { width, height } = formatSize(
        availableFormat(opts.format, heifSupported()),
        photoExportPlan(photo.width, photo.height, photo.edit, opts.size),
      );
      return `${width} × ${height} px`;
    } catch (error) {
      reportError('export', error);
      return t(error instanceof Error ? error.message : String(error));
    }
  }
  const preview = p && <ExportPreview photo={p} />;
  return (
    <View style={s.screen}>
      {result && (
        <ExportResultDialog result={result} preview={preview} close={close} />
      )}
      <Header title={t('Exportación')} back={goBack} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 23 }}>
        {p && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ borderRadius: 8, overflow: 'hidden' }}>
              {preview}
            </View>
            <View style={{ gap: 6, flex: 1 }}>
              <Txt weight="600">
                {t(exportIds.length === 1 ? '{count} foto' : '{count} fotos', {
                  count: exportIds.length,
                })}
              </Txt>
              {exportIds.length === 1 && (
                <Txt size={13} color={C.muted}>
                  {outputSize(p)}
                </Txt>
              )}
              <Txt size={12} color={C.muted}>
                {t('Procesamiento local')}
              </Txt>
            </View>
          </View>
        )}
        <Txt size={13} color={C.muted}>{t('Estos ajustes se recuerdan para la próxima exportación.')}</Txt>
        <ExportConfig value={opts} change={change} />
        <BatchSignatureControl value={opts.signature} onChange={signature => change({ signature })} />
        <Txt size={12} color={C.muted}>
          {t(
            'La exportación crea una copia sin modificar el archivo original.',
          )}
        </Txt>
        {p && exportIds.length === 1 && (
          <Group>
            <Row
              title={t('Guardar como preset')}
              icon={Bookmark}
              onPress={() => saveRecipe(p.edit, p.preview)}
            />
          </Group>
        )}
      </ScrollView>
      <View style={{ padding: 19, gap: 10 }}>
        <Button
          icon={Download}
          onPress={() => run()}
          progress={exportBusy ? exportProgress / exportIds.length : undefined}
        >
          {!exportBusy
            ? t('Guardar en el dispositivo')
            : exportIds.length === 1
              ? t('Procesando imagen…')
              : t('Procesando {progress} de {total}…', {
                  progress: Math.min(exportIds.length, Math.floor(exportProgress) + 1),
                  total: exportIds.length,
                })}
        </Button>
        {exportBusy ? (
          <Button secondary onPress={() => exportJob.current?.abort()}>
            {t('Cancelar')}
          </Button>
        ) : (
          <>
            {exportIds.length === 1 && (
              <Button secondary icon={Share2} onPress={() => run(true)}>
                {t('Compartir…')}
              </Button>
            )}
            {exportIds.length === 1 &&
              (p?.edit.composition?.kind === 'wiggle' ||
                p?.edit.composition?.kind === 'parallax') && (
                <Button secondary onPress={() => run(true, true)}>
                  {t('Compartir GIF')}
                </Button>
              )}
          </>
        )}
      </View>
    </View>
  );
}
