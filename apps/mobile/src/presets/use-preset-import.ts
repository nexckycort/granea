import {useRef,useState} from 'react';
import {discardPicked} from '../lib/picked-files';
import { showDialog } from '../components/ui/dialog';
import * as DocumentPicker from 'expo-document-picker';
import type {Recipe} from '../editor/model';
import type {ImportReport} from './lightroom-preset';
import {useTranslation} from '../i18n/language-provider';
import {useLatest} from '../lib/use-latest';
import {reportError} from '../lib/report-error';

export function usePresetImport(recipes:Recipe[],onChange:(recipes:Recipe[])=>void,onImported:()=>void){
 const t=useTranslation();
 const latest=useLatest(recipes);
 const [phase,transition]=useState<'idle'|'picking'|'reading'>('idle');
 const busy=phase!=='idle';
 const lock=useRef(false);
 const report=(error:unknown)=>showDialog(t('Archivo de preset'),t(error instanceof Error?error.message:String(error)));
 async function importRecipe(){
  if(lock.current)return;
  lock.current=true;
  transition('picking');
  try{
   // Android hides .xmp, .lrtemplate and .dng files behind narrower MIME filters.
   const result=await DocumentPicker.getDocumentAsync({type:'*/*',multiple:true,copyToCacheDirectory:true});
   if(result.canceled)return;
   transition('reading');
   const {importPresetFile,mergeReports}=await import('./preset-import');
   const imported:Recipe[]=[],reports:ImportReport[]=[],failures:string[]=[];
   for(const asset of result.assets){
    try{
     const {recipe,report}=await importPresetFile(asset);
     imported.push(recipe);
     if(report)reports.push(report);
    }catch(error){reportError('preset-import',error);failures.push(asset.name+': '+t(error instanceof Error?error.message:String(error)));}
    finally{discardPicked(asset.uri);}
   }
   // Importing awaits file reads, so merge into the newest list rather than the one captured at the start.
   if(imported.length){onChange([...imported,...latest.current]);onImported();}
   const {approximated,unsupported}=mergeReports(reports);
   if(!failures.length&&!approximated.length&&!unsupported.length)return;
   showDialog(t('Presets importados'),[
    imported.length===1?t('1 preset importado.'):t('{count} presets importados.',{count:imported.length}),
    approximated.length?t('Aproximados: {items}',{items:approximated.map(item=>t(item)).join(', ')}):'',
    unsupported.length?t('No compatibles: {items}',{items:unsupported.map(item=>t(item)).join(', ')}):'',
    ...failures.slice(0,5),
    failures.length>5?t('Y {count} archivos más con errores.',{count:failures.length-5}):'',
   ].filter(Boolean).join('\n\n'));
  }catch(error){report(error);}
  finally{lock.current=false;transition('idle');}
 }
 return {busy,importRecipe};
}
