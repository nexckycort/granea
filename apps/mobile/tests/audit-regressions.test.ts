import {expect,test} from 'bun:test';
import {createAutosave} from '../src/collage/autosave';
import {freshEdit,photoRecipeEdit,presetEdit} from '../src/editor/model';
import {checkExportSignal} from '../src/export/export-plan';
import {incomingQueue,nextStep,placeOf} from '../src/import/incoming';
import {reportError,sendErrorsTo} from '../src/lib/report-error';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
import {neutralEyes} from '../src/makeup/eye-tools';

test('a preset made outside the editor applies the same secondary face settings after reopening',()=>{
 const edit=presetEdit({...freshEdit(),people:[{id:'right',eyes:{...neutralEyes,brightness:60}}]});
 const recipe={id:'portrait',name:'Portrait',description:'',edit};
 const raw=encodeLibrary({...blank,recipes:[recipe]});
 const saved=decodeLibrary(raw,'file:///').library.recipes[0]!;
 expect(edit.people).toBeUndefined();
 for(const item of [recipe,saved])expect(photoRecipeEdit(freshEdit(),item).eyes?.brightness).toBe(60);
});

test('an incoming photo or widget cannot silently dismiss feedback or backup',()=>{
 for(const pathname of ['/settings/feedback','/settings/backup']){
  const place=placeOf({pathname,modal:false,importing:false});
  expect(place).toBe('busy');
  const queue=incomingQueue({kind:'empty'},{type:'received',photos:[{uri:'file:///test.jpg',name:'test.jpg',received:'photo'}]});
  expect(nextStep(queue,place)).toBe('ask');
  const deferred=incomingQueue(incomingQueue(queue,{type:'asked'}),{type:'later'});
  expect(nextStep(deferred,place)).toBe('wait');
  expect(nextStep(deferred,'free')).toBe('import');
 }
});

test('export cancellation stays out of diagnostics while real errors are sent',()=>{
 const reports:unknown[]=[];
 sendErrorsTo(error=>reports.push(error));
 try{
  const controller=new AbortController();
  controller.abort();
  let caught=false;
  try{checkExportSignal(controller.signal);}catch(error){caught=true;reportError('export',error);}
  expect(caught).toBe(true);
  const failure=new Error('disk');
  reportError('export',failure);
  expect(reports).toEqual([failure]);
 }finally{sendErrorsTo(undefined);}
});

test('autosave can retry a writer that throws before returning a promise',async()=>{
 const attempts:number[]=[];
 const autosave=createAutosave<number>(value=>{
  attempts.push(value);
  if(attempts.length===1)throw new Error('disk');
  return Promise.resolve();
 },()=>{});
 autosave.change(1);
 expect(await autosave.flush()).toBe(false);
 expect(await autosave.flush()).toBe(true);
 expect(attempts).toEqual([1,1]);
});
