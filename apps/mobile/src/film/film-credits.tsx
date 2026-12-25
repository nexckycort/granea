import {ExternalLink} from 'lucide-react-native';
import {Linking} from 'react-native';
import {showDialog} from '../components/ui/dialog';
import {Group,Row,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

/** The license asks for this exact credit, so it is not translated. */
export const filmCredit='Film simulations from GlassMeter by Glass Works (glass-works.ai)';
export const filmLicense='https://creativecommons.org/licenses/by/4.0/';

export function FilmCredits(){
 const t=useTranslation();
 return <>
  <Txt weight="600">{t('Simulaciones de película')}</Txt>
  <Txt>{filmCredit}</Txt>
  <Txt color={C.muted}>{t('Con licencia CC BY 4.0. Granea adaptó los valores: eligió doce películas, les dio otros nombres, convirtió el color a sRGB y ajustó el grano y la halación.')}</Txt>
  <Group><Row title={t('Ver la licencia CC BY 4.0')} subtitle={filmLicense} icon={ExternalLink} divider={false}
   onPress={()=>{Linking.openURL(filmLicense).catch(()=>showDialog(t('Código abierto'),t('No se pudo abrir la licencia.')));}}/></Group>
 </>;
}
