import {useState} from 'react';
import {Image,type ImageProps} from 'react-native';
import type {Photo} from '../editor/model';
import {reportImageFailure} from '../lib/image-cache';
import {useTranslation} from '../i18n/language-provider';
import {Txt} from '../components/ui/ui';
import {createThumbnailFailures,thumbnailUri} from './thumbnail-source';

const broken=createThumbnailFailures();

/** Shows the grid thumbnail, or the preview when the thumbnail cannot be opened. */
export function Thumbnail({photo,...props}:{photo:Photo}&Pick<ImageProps,'style'|'resizeMode'>){
 const t=useTranslation();
 const [failed,setFailed]=useState<string>();
 const uri=thumbnailUri(photo,failed,broken.has);
 if(uri===null)return <Txt size={12}>{t('No se pudo abrir la imagen.')}</Txt>;
 // Native errors reach JavaScript late and carry no file name. The key gives each file its own view,
 // so the error of a file that was just replaced cannot be blamed on the new one.
 return <Image key={uri} {...props} source={{uri}} onError={()=>{
  setFailed(uri);
  if(uri===photo.thumb)broken.add(uri);
  reportImageFailure(uri);
 }}/>;
}
