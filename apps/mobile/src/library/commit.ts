import type {Library} from './library-codec';
import type {createPersister} from './persister';

type Writer=Pick<ReturnType<typeof createPersister>,'save'|'abandon'>;

/**
 * Replaces the whole library, on disk first and on screen after. Automatic saves are held back meanwhile, because
 * one that was already scheduled would write the old library over the new one. When the write fails, both the
 * file and the screen keep the current library.
 */
export async function commitLibrary({read,writer,hold,show}:{
 read:()=>Library;writer:Writer;hold:(held:boolean)=>void;show:(update:(current:Library)=>Library)=>void;
},build:(current:Library)=>Library,before:(next:Library)=>Promise<void>,after:()=>Promise<void>){
 hold(true);
 try{
  const base=read(),next=build(base);
  await before(next);
  if(await writer.save(next)!==next){
   writer.abandon(next);
   throw new Error('No se pudieron guardar los cambios');
  }
  // A background task may have added a thumbnail or a face in the meantime.
  show(current=>current===base?next:build(current));
  try{await after();}catch{}
  return next;
 }finally{hold(false);}
}
