import {freshEdit,uid,type Photo} from '../editor/model';
import type {Picture} from './layout';

export function selectedPhotos(photos:Photo[],ids:string[]){
 const byId=new Map(photos.map(p=>[p.id,p]));
 return ids.flatMap(id=>byId.get(id)??[]);
}

export function routedPhotos(photos:Photo[],raw?:string){
 if(!raw)return [];
 try{
  const ids:unknown=JSON.parse(raw);
  if(Array.isArray(ids)&&ids.every((id):id is string=>typeof id==='string'))return selectedPhotos(photos,ids);
 }catch{}
 return [];
}

export function localPhoto(picture:Picture):Photo{
 if(picture.source)return picture.source;
 const edit=freshEdit(),created=Date.now();
 return {id:uid(),uri:picture.uri,preview:picture.preview,width:picture.sourceWidth??1,height:picture.sourceHeight??1,
  name:'',favorite:false,created,edit,history:[{edit,time:created,name:'Original'}]};
}

export function withSource(source:Photo,preview:string,picture?:Picture):Picture{
 return {zoom:1,horizontal:0,vertical:0,...picture,source,preview,uri:source.uri,sourceWidth:source.width,sourceHeight:source.height};
}
