import {useState} from 'react';
import {useCatalog} from '../library/catalog-provider';
import type {Photo} from '../editor/model';
import type {Face} from './face';

export function useSelectedPerson(photo:Photo){
 const {setDB}=useCatalog();
 const [selected,select]=useState<Face>();
 function commit(){
  if(!selected)return;
  setDB(db=>({...db,photos:db.photos.map(p=>p.id===photo.id?{...p,face:selected}:p)}));
  select(undefined);
 }
 return {face:selected??photo.face,select,commit,cancel:()=>select(undefined)};
}
