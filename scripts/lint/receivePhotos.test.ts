import {expect,test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const mobile=join(import.meta.dir,'../../apps/mobile');
const read=(path:string)=>readFileSync(join(mobile,path),'utf8');
const native=(name:string)=>read('modules/granea-incoming/android/src/main/java/cc/evuo/granea/incoming/'+name+'.kt');
type Filter={action:string;category:string[];data:{scheme?:string;mimeType?:string}[]};
const {expo}=JSON.parse(read('app.json')) as {expo:{
 ios:{infoPlist:Record<string,unknown>&{CFBundleDocumentTypes:{LSItemContentTypes:string[]}[]}};
 android:{permissions:string[];blockedPermissions:string[];intentFilters:Filter[]};
}};

test('Android offers Granea only for images, never for files by path or web links',()=>{
 const {intentFilters}=expo.android;
 expect(intentFilters.map(({action})=>action)).toEqual(['SEND','SEND_MULTIPLE','VIEW','EDIT']);
 for(const {action,category,data} of intentFilters){
  expect(category).toEqual(['DEFAULT']);
  expect(data).toEqual([action.startsWith('SEND')?{mimeType:'image/*'}:{scheme:'content',mimeType:'image/*'}]);
 }
});

test('receiving photos needs no permission',()=>{
 expect(expo.android.permissions).toEqual(['android.permission.CAMERA','android.permission.WRITE_EXTERNAL_STORAGE']);
 expect(expo.android.blockedPermissions).toContain('android.permission.READ_MEDIA_IMAGES');
 expect(read('modules/granea-incoming/android/src/main/AndroidManifest.xml').trim()).toBe('<manifest />');
});

test('iOS hands over copies of photos instead of the originals',()=>{
 expect(expo.ios.infoPlist.LSSupportsOpeningDocumentsInPlace).toBe(false);
 expect(expo.ios.infoPlist.CFBundleDocumentTypes.flatMap(type=>type.LSItemContentTypes)).toEqual(expect.arrayContaining(['public.jpeg','public.heic','com.adobe.raw-image']));
});

test('the native module and JavaScript agree on limits, codes and folder',()=>{
 const incoming=read('src/import/incoming.ts'),copier=native('PhotoCopier'),store=native('Incoming');
 function number(source:string,name:string){
  const match=source.match(new RegExp(name+'\\s*=\\s*([\\d_]+)'));
  if(!match)throw new Error('Missing limit '+name);
  const value=Number(match[1].replaceAll('_',''));
  expect(Number.isFinite(value)).toBe(true);
  return value;
 }
 expect(number(native('ReceivedIntent'),'MAX_FILES')).toBe(number(incoming,'maxReceivedFiles'));
 expect(number(copier,'MAX_PIXELS')).toBe(number(read('src/library/storage.ts'),'maxImportPixels'));
 expect(copier).toContain('MAX_BYTES = 256L * 1024 * 1024');
 expect(incoming).toContain('maxReceivedBytes=256*1024*1024');
 const codes=incoming.match(/failures=\[([^\]]+)\]/)?.[1]?.match(/\w+/g);
 expect(new Set([...(copier+store).matchAll(/(?:CopyFailure\(|failures \+= )"(\w+)"/g)].map(match=>match[1]))).toEqual(new Set(codes));
 expect(store).toContain('FOLDER = "granea-incoming"');
 expect(read('src/import/incoming-files.ts')).toContain("'granea-incoming'");
});

test('Granea refuses files by path and files served by its own providers',()=>{
 const copier=native('PhotoCopier');
 expect(copier).toContain('uri.scheme != ContentResolver.SCHEME_CONTENT');
 expect(copier).toContain('provider?.packageName == context.packageName');
 // Checked before anything is opened.
 const check=copier.indexOf('requireForeign(uri)');
 expect(check).toBeGreaterThanOrEqual(0);
 expect(check).toBeLessThan(copier.indexOf('write(uri, target)'));
});
