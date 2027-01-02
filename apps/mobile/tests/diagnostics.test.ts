import {createNexo} from '@nexckycort/nexo';
import {afterEach,expect,mock,test} from 'bun:test';
import {emailLooksValid,feedbackPayload} from '../src/diagnostics/feedback-form';
import {createKeyFiles} from '../src/diagnostics/key-files';
import {scrub,scrubBody} from '../src/diagnostics/scrub';
import {PermissionError} from '../src/lib/permission-error';
import {reportError,sendErrorsTo} from '../src/lib/report-error';

afterEach(()=>sendErrorsTo(undefined));

test('a handled failure is reported with its area, and choices of the person are not',()=>{
 const sent:string[]=[];
 reportError('export',new Error('before the client starts'));
 sendErrorsTo((error,area)=>sent.push(area+':'+(error as Error).message));
 reportError('export',new Error('disk full'));
 reportError('export',new PermissionError('denied'));
 reportError('export',Object.assign(new Error('stopped'),{name:'AbortError'}));
 expect(sent).toEqual(['export:disk full']);
});

test('a failure repeated on every frame is sent a few times only',()=>{
 let sent=0;
 sendErrorsTo(()=>sent++);
 for(let frame=0;frame<200;frame++)reportError('render',new Error('shader'));
 expect(sent).toBe(3);
 reportError('render',new Error('another shader'));
 expect(sent).toBe(4);
});

test('file locations are removed and the useful part of the stack stays',()=>{
 expect(scrub('Cannot open file:///data/user/0/cc.evuo.granea/cache/DocumentPicker/Boda%20Ana.jpg now')).toBe('Cannot open <file> now');
 expect(scrub('content://media/external/images/1000 failed')).toBe('<file> failed');
 expect(scrub('open failed: /storage/emulated/0/DCIM/Boda Ana.jpg')).toBe('open failed: <file>');
 expect(scrub('at save (address at /private/var/containers/Bundle/Application/AB-12/Granea.app/main.jsbundle:1:2345)')).toBe('at save (address at main.jsbundle:1:2345)');
 expect(scrub('at save (address at index.android.bundle:1:2345)')).toBe('at save (address at index.android.bundle:1:2345)');
});

test('a name is removed whole when it holds quotes, commas or parentheses, or comes without its path',()=>{
 expect(scrub('/storage/emulated/0/DCIM/Boda (Ana).jpg: open failed: ENOENT (No such file or directory)')).toBe('<file>: open failed: ENOENT (No such file or directory)');
 expect(scrub("/mnt/user/0/Ana's birthday, 2026.HEIC: open failed")).toBe('<file>: open failed');
 expect(scrub('Intent { dat=content://media/Boda%20(Ana).jpg typ=image/jpeg }')).toBe('Intent { dat=<file> typ=image/jpeg }');
 expect(scrub('The file “Boda Ana.jpg” couldn’t be opened.')).toBe('The file <file> couldn’t be opened.');
 expect(scrub('El archivo «Boda Ana.jpg» no se ha podido abrir.')).toBe('El archivo <file> no se ha podido abrir.');
});

/** What the native side of the SDK saves: kind, message, build, time and frames. */
const nativeReport=['java.io.FileNotFoundException','/storage/emulated/0/DCIM/Boda (Ana).jpg: open failed: ENOENT','0.3.5 (60)','1798880000','*at cc.evuo.granea.raw.Decoder.open(Decoder.kt:12)','at libc.so+0x1f0 (abort+0x8)'].join('\n');

test.each([true,false])('a native crash is sent without file names, and only with reports on: %p',async reportErrors=>{
 let saved:string|null=nativeReport;
 await mock.module('react-native',()=>({NativeModules:{NexoNativeCrash:{take:()=>{const text=saved;saved=null;return text;}}}}));
 const {reportNativeCrash}=await import('@nexckycort/nexo/react-native');
 const requests:{url:string;body:string}[]=[];
 const stored=new Map<string,string>();
 const client=createNexo({
  endpoint:'https://nexo.test',publicKey:'pk_test',reportErrors,anonymousId:false,refreshIntervalMs:0,captureUnhandled:false,
  storage:{getItem:key=>stored.get(key)??null,setItem:(key,value)=>{stored.set(key,value);},removeItem:key=>{stored.delete(key);}},
  fetch:((url:string,init?:RequestInit)=>{
   requests.push({url,body:typeof init?.body==='string'?scrubBody(url,init.body):''});
   return Promise.resolve(Response.json({flags:{}}));
  }) as typeof fetch,
 });
 reportNativeCrash(client);
 await client.ready;
 await client.flush();
 // Turning reports on later must not bring the crash back.
 client.setErrorReporting(true);
 reportNativeCrash(client);
 await client.flush();
 client.close();
 expect(saved).toBeNull();
 const sent=requests.filter(request=>request.url.endsWith('/v1/errors'));
 expect(sent).toHaveLength(reportErrors?1:0);
 expect([...stored.values()].join()).not.toContain('FileNotFoundException');
 if(!reportErrors)return;
 const {events}=JSON.parse(sent[0]!.body) as {events:{type:string;message:string;stack:string;fatal:boolean;tags:Record<string,string>}[]};
 expect(events).toHaveLength(1);
 expect(events[0]).toMatchObject({type:'java.io.FileNotFoundException',message:'<file>: open failed: ENOENT',fatal:true,tags:{mechanism:'native',crashBuild:'0.3.5 (60)'}});
 expect(events[0]!.stack).toContain('at cc.evuo.granea.raw.Decoder.open(Decoder.kt:12)');
 expect(sent[0]!.body).not.toMatch(/Boda|Ana/);
});

test('requests to Nexo leave without file names, identifiers, or changes to what was written',async()=>{
 const requests:{url:string;body:string}[]=[];
 const files=new Map<string,string>();
 const client=createNexo({
  endpoint:'https://nexo.test',publicKey:'pk_test',anonymousId:false,refreshIntervalMs:0,captureUnhandled:false,
  storage:createKeyFiles(name=>({
   get exists(){return files.has(name);},textSync:()=>files.get(name)!,write:text=>files.set(name,text),delete:()=>{files.delete(name);},
  })),
  fetch:((url:string,init?:RequestInit)=>{
   const body=typeof init?.body==='string'?scrubBody(url,init.body):'';
   requests.push({url,body});
   return Promise.resolve(Response.json({id:'1',flags:{}}));
  }) as typeof fetch,
 });
 await client.ready;
 client.captureException(new Error('Cannot decode file:///data/user/0/x/Boda.jpg'),{tags:{area:'import'}});
 await client.flush();
 await client.reportBug({message:'I opened /storage/emulated/0/a.jpg'});
 client.close();
 const errors=requests.find(request=>request.url.endsWith('/v1/errors'))!.body;
 expect(errors).toContain('Cannot decode <file>');
 expect(errors).toContain('import');
 const feedback=requests.find(request=>request.url.endsWith('/v1/feedback'))!.body;
 expect((JSON.parse(feedback) as {message:string}).message).toBe('I opened /storage/emulated/0/a.jpg');
 expect(requests.map(request=>request.url+request.body).join()).not.toMatch(/Boda|anonymousId/);
});

test('feedback needs a message, and an email only when it is well written',()=>{
 expect(feedbackPayload({message:'  ',email:''})).toBeNull();
 expect(feedbackPayload({message:' Más marcos ',email:' '})).toEqual({message:'Más marcos'});
 expect(feedbackPayload({message:'Hola',email:'ana@'})).toBeNull();
 expect(feedbackPayload({message:'Hola',email:' ana@correo.com '})).toEqual({message:'Hola',email:'ana@correo.com'});
 expect(emailLooksValid('')).toBe(true);
});
