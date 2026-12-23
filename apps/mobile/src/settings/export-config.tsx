import { View } from 'react-native';
import { Control, Group, Row, Segments, Toggle, Txt } from '../components/ui/ui';
import { defaults, type Settings } from '../editor/model';
import { availableFormat, exportFormats } from '../export/export-format';
import { hdrSupported, heifSupported } from '../export/photo-encoder';
import { useTranslation } from '../i18n/language-provider';
import { C } from '../theme/theme';

const limits: Partial<Record<Settings['size'], string>> = {
  '4K': 'Hasta 3840 px',
  Alta: 'Hasta 2048 px',
  Media: 'Hasta 1280 px',
  '1080 px': 'Hasta 1080 px',
};

export function ExportConfig({ value, change }: { value: Settings; change: (value: Partial<Settings>) => void }) {
  const t = useTranslation();
  const heif = heifSupported();
  const format = availableFormat(value.format, heif);
  const formatNote = !heif
    ? 'HEIF no está disponible en este dispositivo.'
    : format === 'HEIF' && 'HEIF ocupa menos que JPEG con una calidad parecida. Algunas aplicaciones antiguas no lo abren.';
  return (
    <View style={{ gap: 19 }}>
      <View style={{ gap: 9 }}>
        <Txt weight="600" size={14}>{t('Formato')}</Txt>
        <Segments items={exportFormats(heif)} value={format} onChange={next => change({ format: next })} />
        {formatNote && <Txt size={12} color={C.muted}>{t(formatNote)}</Txt>}
      </View>
      <View style={{ gap: 9 }}>
        <Txt weight="600" size={14}>{t('Resolución')}</Txt>
        <Segments items={['Original', '4K', 'Alta', 'Media', '1080 px']} value={value.size} onChange={size => change({ size })} />
        <Txt size={12} color={C.muted}>{t(limits[value.size] ?? 'Conservar dimensiones de origen, tras el recorte.')}</Txt>
      </View>
      {format !== 'PNG' && (
        <Control
          name={t('Calidad')}
          value={value.quality}
          onChange={quality => change({ quality })}
          min={1}
          max={100}
          resetValue={defaults.quality}
          format={v => v + '%'}
        />
      )}
      {format === 'JPEG' && hdrSupported() && (
        <Group>
          <Row
            title={t('Conservar HDR')}
            subtitle={t('Mantiene el brillo de las fotos Ultra HDR al recortar, girar o hacer ajustes leves. Con otros cambios, o con firma, la copia se guarda en SDR. Solo en JPEG.')}
            divider={false}
            right={<Toggle label={t('Conservar HDR')} value={value.keepHdr === true} onChange={keepHdr => change({ keepHdr })} />}
          />
        </Group>
      )}
    </View>
  );
}
