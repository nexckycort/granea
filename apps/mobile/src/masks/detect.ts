import {File} from 'expo-file-system';
import {decode,readRaster,runSegmentation} from '../cutout/cutout-engine';
import {fitEdge} from '../cutout/cutout-model';
import {maskFinder} from '../cutout/detect-masks';
import {maskEdge} from '../cutout/segment';
import {defaults,freshEdit,type Edit,type Photo} from '../editor/model';
import {renderFile} from '../render/engine';
import {uniforms} from '../render/shader';
import type {Found} from './detection';
import {saveArea} from './mask-files';
import {photoMapper} from './mask-geometry';
import type {FoundKind} from './mask-model';
import {refineEdges,turnBack} from './mask-raster';
import {areaSize} from './mask-shader';

const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

/** A photo standing on its side hides people and skies from the models, and a composition is what the masks lie on. */
async function uprightFile(photo:Photo,edit:Edit,signal:AbortSignal){
 const source=edit.composition?.source;
 const composition=edit.composition&&source?{...edit.composition,source:{...source,uri:source.preview}}:undefined;
 return new File(await renderFile({...photo,uri:photo.preview},{...freshEdit(),rotation:edit.rotation,composition},
  {...defaults,format:'JPEG',quality:95,signature:false},signal,1280));
}

/** Finds an area in the uncropped photo and stores it. Null means nothing was found, or that the run was cancelled. */
export async function detectArea(photo:Photo,edit:Edit,target:FoundKind,signal:AbortSignal):Promise<Found|null>{
 const turned=edit.rotation%360!==0;
 const rendered=turned||edit.composition?await uprightFile(photo,edit,signal):undefined;
 try{
  if(signal.aborted)return null;
  const file=rendered??new File(photo.preview);
  const stored=areaSize(photo.width,photo.height),sideways=edit.rotation%180!==0;
  const size=sideways?{width:stored.height,height:stored.width}:stored;
  const small=fitEdge(size.width,size.height,maskEdge);
  const image=await decode(file);
  let colors,fine;
  try{colors=readRaster(image,small);fine=readRaster(image,size);}finally{image.dispose();}
  if(signal.aborted)return null;
  const base=target==='Cielo'?'sky':'subject';
  const result=await runSegmentation({raster:colors,find:maskFinder(async()=>file.uri,small)},base,[],rendered?null:photo.face,signal);
  // Without a model, a doubtful subject is only a guess about what sits near the centre.
  if(!result||result.coverage<.002||(base==='subject'&&result.doubtful&&!result.detected))return null;
  const steps=refineEdges({...small,data:result.mask},colors,fine);
  let step=steps.next();
  while(!step.done){
   await pause();
   if(signal.aborted)return null;
   step=steps.next();
  }
  const map=photoMapper(uniforms({...freshEdit(),rotation:edit.rotation},size.width,size.height,stored.width,stored.height));
  const area=turned?turnBack(step.value,stored,map):step.value;
  return {raster:await saveArea(area),doubtful:result.doubtful};
 }finally{
  if(rendered?.exists)rendered.delete();
 }
}
