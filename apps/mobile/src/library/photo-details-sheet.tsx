import {File} from 'expo-file-system';
import {useCallback,useMemo} from 'react';
import {ScrollView} from 'react-native';
import {Group,Row,Sheet} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useLanguage,useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';
import {useResource} from '../lib/use-resource';
import {useCatalog} from './catalog-provider';
import {fileSizeLabel,photoDetails} from './photo-details';

async function fileSize(uri:string){
 try{
  const file=new File(uri);
  return await Promise.resolve(file.exists?file.size:null);
 }catch(error){
  reportError('photo-details',error);
  throw error;
 }
}

/** Mount it to open it. The file is read then, and never before. */
export function PhotoDetails({photo,close}:{photo:Photo;close:()=>void}){
 const t=useTranslation(),language=useLanguage();
 const {recipes}=useCatalog().db;
 const {uri}=photo;
 const size=useResource(useCallback(()=>fileSize(uri),[uri]));
 const details=useMemo(()=>photoDetails(photo,recipes,language,t),[photo,recipes,language,t]);
 return <Sheet visible title={t('Detalles de la foto')} onClose={close}>
  <ScrollView><Group>
   {details.map(({name,value})=><Row key={name} title={name} subtitle={value}/>)}
   <Row title={t('Tamaño del archivo')} subtitle={fileSizeLabel(size,language,t)} divider={false}/>
  </Group></ScrollView>
 </Sheet>;
}
