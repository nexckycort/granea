import {View} from 'react-native';
import {Button,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

export function CrashScreen({retry}:{retry:()=>void}){
 const t=useTranslation();
 return <View style={[s.screen,{justifyContent:'center',padding:30,gap:14}]}>
  <Title>{t('Algo salió mal')}</Title>
  <Txt color={C.muted}>{t('Tus fotos siguen guardadas. Vuelve a intentarlo y, si se repite, cierra Granea y ábrela de nuevo.')}</Txt>
  <Button onPress={retry}>{t('Reintentar')}</Button>
 </View>;
}
