import { Redirect, router, useFocusEffect } from 'expo-router';
import { Bookmark, Download, Share2 } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  ScrollView,
  View,
} from 'react-native';
import { Button, Group, Header, Row, Txt, s } from '../components/ui/ui';
import { cropSize } from '../editor/model';
import { exportBatch } from '../export/export-batch';
import { exportMotionGif } from '../export/export-motion-gif';
import { useExportQueue } from '../export/export-queue-provider';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import { usePresetDraft } from '../presets/preset-draft-provider';
import { PhotoRender } from '../render/engine';
import { BatchSignatureControl, SignatureControl } from '../signature/signature-ui';
import { ExportConfig } from '../settings/settings-screen';
import { C } from '../theme/theme';
export function ExportScreen() {
  const { db, buzz } = useCatalog();
  const { exportIds } = useExportQueue();
  const { saveRecipe } = usePresetDraft();
  const t = useTranslation();
  const err = (error: unknown) =>
    t(error instanceof Error ? error.message : String(error));
  const [signature, setSignature] = useState<boolean>();
  const [opts, setOpts] = useState(db.settings);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const exportJob = useRef<AbortController | null>(null);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!exportJob.current) return false;
        exportJob.current.abort();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  const goBack = () => {
    if (exportJob.current) exportJob.current.abort();
    else router.back();
  };
  if (!exportIds.length) return <Redirect href="/" />;
  async function exportPhotos(share = false, gif = false) {
    if (exportJob.current) return;
    const job = new AbortController();
    exportJob.current = job;
    setExportBusy(true);
    setExportProgress(0);
    try {
      const photos = db.photos.filter((photo) => exportIds.includes(photo.id));
      if (gif && photos.length === 1) {
        await exportMotionGif(
          photos[0],
          { ...opts, signature: signature ?? photos[0].cameraLook?.signature },
          t('Compartir foto animada'),
          job.signal,
          setExportProgress,
        );
        return;
      }
      const done = await exportBatch({
        photos,
        settings: { ...opts, signature },
        share,
        shareTitle: t('Compartir foto'),
        signal: job.signal,
        onProgress: setExportProgress,
      });
      if (!share) {
        buzz();
        Alert.alert(
          t('Exportación completada'),
          t(
            done === 1
              ? '{count} foto guardada en tu dispositivo.'
              : '{count} fotos guardadas en tu dispositivo.',
            { count: done },
          ),
        );
      }
    } catch (error) {
      if (!job.signal.aborted)
        Alert.alert(t('No se pudo exportar'), err(error));
    } finally {
      exportJob.current = null;
      setExportBusy(false);
    }
  }
  const p = db.photos.find((x) => x.id === exportIds[0]);
  const r = p ? cropSize(p.width, p.height, p.edit) : null;
  const signed = signature ?? p?.cameraLook?.signature ?? false;
  const scale = r ? Math.min(120 / r.w, 140 / r.h) : 1;
  return (
    <View style={s.screen}>
      <Header title={t('Exportar')} back={goBack} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 23 }}>
        {p && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ borderRadius: 8, overflow: 'hidden' }}>
              <PhotoRender
                uri={p.preview}
                face={p.face}
                edit={p.edit}
                signature={signed}
                width={r ? r.w * scale : 80}
                height={r ? r.h * scale : 100}
                sourceW={p.width}
                sourceH={p.height}
              />
            </View>
            <View style={{ gap: 6, flex: 1 }}>
              <Txt weight="600">
                {t(exportIds.length === 1 ? '{count} foto' : '{count} fotos', {
                  count: exportIds.length,
                })}
              </Txt>
              {r && exportIds.length === 1 && (
                <Txt size={13} color={C.muted}>
                  {Math.round(r.w)} × {Math.round(r.h)} px
                </Txt>
              )}
              <Txt size={12} color={C.muted}>
                {t('Procesamiento local')}
              </Txt>
            </View>
          </View>
        )}
        {exportIds.length > 1 ? (
          <BatchSignatureControl value={signature} onChange={setSignature} />
        ) : (
          <SignatureControl value={signed} onChange={setSignature} />
        )}
        <ExportConfig
          value={opts}
          change={(v) => setOpts((o) => ({ ...o, ...v }))}
        />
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
              onPress={() => saveRecipe(p.edit)}
            />
          </Group>
        )}
      </ScrollView>
      <View style={{ padding: 19, gap: 10 }}>
        {exportBusy ? (
          <View style={{ padding: 12, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator color={C.sand} />
            <Txt color={C.muted}>
              {t('Procesando imagen…')}{' '}
              {Math.round((exportProgress / exportIds.length) * 100)}%
            </Txt>
            <Button secondary onPress={() => exportJob.current?.abort()}>
              {t('Cancelar')}
            </Button>
          </View>
        ) : (
          <>
            <Button icon={Download} onPress={() => exportPhotos()}>
              {t('Guardar en el dispositivo')}
            </Button>
            {exportIds.length === 1 && (
              <Button
                secondary
                icon={Share2}
                onPress={() => exportPhotos(true)}
              >
                {t('Compartir…')}
              </Button>
            )}
            {exportIds.length === 1 &&
              (p?.edit.composition?.kind === 'wiggle' ||
                p?.edit.composition?.kind === 'parallax') && (
                <Button secondary onPress={() => exportPhotos(true, true)}>
                  {t('Compartir GIF')}
                </Button>
              )}
          </>
        )}
      </View>
    </View>
  );
}
