import {useMemo,useState} from 'react';
import {useCatalog} from '../library/catalog-provider';
import {uid,type Edit,type Photo} from '../editor/model';
import {maxOtherFaces,type Face,type PersonFace,type PhotoFace} from './face';
import {personIndex} from './people';

function withPeople(face:PhotoFace|null|undefined,added:PersonFace[]){
 if(!face)return face;
 const others=face.others??[];
 const missing=added.filter(person=>!others.some(other=>other.id===person.id));
 return missing.length?{...face,others:[...others,...missing]}:face;
}

/**
 * Whom the retouch panels edit. Landmarks of people picked for the first time stay here until the panel
 * is saved, and only those that were retouched are stored with the photo.
 */
export function useSelectedPerson(photo:Photo){
 const {setDB}=useCatalog();
 const [added,setAdded]=useState<PersonFace[]>([]);
 const [id,setId]=useState<string>();
 const face=useMemo(()=>withPeople(photo.face,added),[photo.face,added]);
 function select(person:Face){
  if(!face)return;
  const others=face.others??[];
  const index=personIndex([face,...others],person);
  if(index>=0){setId(others[index-1]?.id);return;}
  if(others.length>=maxOtherFaces)return;
  const next={...person,id:uid()};
  setAdded([...added,next]);
  setId(next.id);
 }
 function commit(edit:Edit){
  const used=added.filter(person=>edit.people?.some(item=>item.id===person.id));
  if(used.length)setDB(db=>({...db,photos:db.photos.map(p=>p.id===photo.id?{...p,face:withPeople(p.face,used)}:p)}));
 }
 /** Returns a function that takes the canceled choice back. */
 function cancel(){
  setAdded([]);setId(undefined);
  return ()=>{setAdded(added);setId(id);};
 }
 return {id,face,selected:face?.others?.find(person=>person.id===id)??face,select,commit,cancel};
}
