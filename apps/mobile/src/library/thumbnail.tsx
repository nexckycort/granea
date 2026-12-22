import {useState} from 'react';
import {Image,type ImageProps} from 'react-native';
import type {Photo} from '../editor/model';
import {reportImageFailure} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';

/** Shows the grid thumbnail, or the preview when the thumbnail cannot be opened. */
export function Thumbnail({photo,...props}:{photo:Photo}&Pick<ImageProps,'style'|'resizeMode'>){
 const t=useTranslation();
 const [failed,setFailed]=useState<string>();
 const uri=photo.thumb&&failed!==photo.thumb?photo.thumb:photo.preview;
 if(failed===photo.preview)return <Txt size={12}>{t('No se pudo abrir la imagen.')}</Txt>;
 return <Image {...props} source={{uri}} onError={()=>{setFailed(uri);reportImageFailure(uri);}}/>;
}
