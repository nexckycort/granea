import {depthOf} from '../lens/depth';
import { cropSize, type Photo } from '../editor/model';
import { useCatalog } from '../library/catalog-provider';
import { PhotoRender } from '../render/engine';
import { Check, TriangleAlert } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { Modal } from '../components/ui/dialog';
import { spring } from '../components/ui/motion';
import { Press } from '../components/ui/press';
import { Button, Title, Txt } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { openSettings } from '../lib/permissions';
import { C, R } from '../theme/theme';

import type { ExportResult } from './export-state';
import { exportPixelLimit } from './photo-encoder';

export function ExportResultDialog({
  result,
  preview,
  close,
}: {
  result: ExportResult | null;
  preview: ReactNode;
  close: () => void;
}) {
  const t = useTranslation();
  const success = result && 'count' in result;
  const hdrNote = ({ count, hdr }: { count: number; hdr?: number }) => {
    if (hdr === undefined) return '';
    if (hdr === count) return ' ' + t('HDR conservado.');
    if (count === 1) return ' ' + t('Guardada en SDR: la foto no tiene HDR o la edición no permite conservarlo.');
    return ' ' + t('HDR conservado en {hdr} de {count}. Las demás se guardaron en SDR.', { hdr, count });
  };
  const sizeNote = ({ count, reduced }: { count: number; reduced?: number }) => {
    if (!reduced) return '';
    const size = Math.round(exportPixelLimit() / 1e6);
    if (count === 1) return ' ' + t('Se redujo a {size} MP, lo máximo que admite la memoria de este teléfono.', { size });
    return ' ' + t('{reduced} de {count} se redujeron a {size} MP, lo máximo que admite la memoria de este teléfono.', { reduced, count, size });
  };
  const title = !result ? t('Procesando imagen…') : success ? t('Exportación completada') : t('No se pudo exportar');
  const failure = result && 'error' in result ? result : null;
  const message = !result ? null : success
    ? t(
        result.count === 1
          ? '{count} foto guardada en tu dispositivo.'
          : '{count} fotos guardadas en tu dispositivo.',
        { count: result.count },
      ) + sizeNote(result) + hdrNote(result)
    : result.error;

  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={close}>
        <Press scale={1} dim={1} accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <View style={styles.card}>
          <ScrollView contentContainerStyle={styles.body} bounces={false}>
            {!result ? <ActivityIndicator size="large" color={C.sand} /> : success ? (
              <SavedPrint>{preview}</SavedPrint>
            ) : (
              <TriangleAlert color={C.danger} size={40} strokeWidth={1.5} />
            )}
            <View style={styles.copy} accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Title size={33} style={styles.center}>{title}</Title>
              {message && <Txt color={C.sand} style={styles.center}>{message}</Txt>}
            </View>
          </ScrollView>
          <View style={styles.actions}>
            {failure?.denied && <Button onPress={openSettings}>{t('Abrir ajustes')}</Button>}
            {failure?.retry && (
              <Button secondary={failure.denied} onPress={failure.retry}>{t('Reintentar pendientes')}</Button>
            )}
            <Button secondary={!!failure?.denied || !!failure?.retry} onPress={close}>
              {result ? t('Listo') : t('Cancelar')}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** The saved photo lands like a fresh print, and the check follows once it has settled. */
function SavedPrint({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const landed = useSharedValue(0);
  const checked = useSharedValue(0);
  useEffect(() => {
    landed.set(withSpring(1, spring.gentle));
    checked.set(withDelay(120, withSpring(1, spring.bouncy)));
  }, [landed, checked]);
  const print = useAnimatedStyle(() => ({
    opacity: Math.min(1, landed.get() * 2),
    transform: reduced
      ? [{ translateY: 0 }, { rotate: '-4deg' }]
      : [{ translateY: 24 * (1 - landed.get()) }, { rotate: `${-10 + 6 * landed.get()}deg` }],
  }));
  const badge = useAnimatedStyle(() => ({ transform: [{ scale: checked.get() }] }));
  return (
    <View style={styles.art} accessible={false}>
      <Animated.View style={[styles.print, print]}>{children}</Animated.View>
      <Animated.View style={[styles.badge, badge]}>
        <Check size={22} strokeWidth={2.5} color={C.black} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.68)', padding: 22,
  },
  card: {
    width: '100%', maxWidth: 360, maxHeight: '90%', padding: 20,
    borderRadius: R.large, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel,
  },
  body: { alignItems: 'center', gap: 22, paddingTop: 12, paddingBottom: 24 },
  art: { minWidth: 52, minHeight: 52, justifyContent: 'center', alignItems: 'center' },
  print: {
    padding: 4, paddingBottom: 11, borderRadius: R.small, backgroundColor: C.paper,
    boxShadow: '0px 5px 12px #0006',
  },
  badge: {
    position: 'absolute', right: -13, bottom: -7, borderRadius: R.pill,
    width: 40, height: 40, backgroundColor: C.amber, borderWidth: 3,
    borderColor: C.panel, alignItems: 'center', justifyContent: 'center',
  },
  actions: { gap: 10 },
  copy: { width: '100%', gap: 7 },
  center: { textAlign: 'center' },
});

export function ExportPreview({ photo: p }: { photo: Photo }) {
  const { db } = useCatalog();
  const signed = db.settings.signature ?? p.cameraLook?.signature ?? false;
  const r = cropSize(p.width, p.height, p.edit);
  const scale = Math.min(120 / r.w, 140 / r.h);
  return (
    <PhotoRender
      uri={p.preview}
      placeholder={p.thumb}
      face={p.face} depth={depthOf(p)}
      edit={p.edit}
      signature={signed}
      width={r.w * scale}
      height={r.h * scale}
      sourceW={p.width}
      sourceH={p.height}
    />
  );
}
