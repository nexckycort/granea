import {afterEach,expect,spyOn,test} from 'bun:test';
import {settleRestore} from '../src/backup/restore';
import {draft} from '../src/creative/project-codec';
import {blank} from '../src/library/library-codec';
import {Phone} from './fixtures/backup-device';

const phones:Phone[]=[];
function phone(){
 const device=new Phone();
 phones.push(device);
 return device;
}
afterEach(()=>{for(const device of phones.splice(0))device.dispose();});

test('an inventory failure aborts creation instead of leaving projects out of the archive',async()=>{
 const source=phone();
 await source.save(blank);
 source.put('granea-projects/a.json','{}');
 const disk=source.disk();
 spyOn(source,'disk').mockReturnValue({...disk,list:()=>Promise.reject(new Error('EIO'))});
 await expect(source.backup()).rejects.toThrow('EIO');
 expect(source.has('granea-projects/a.json')).toBe(true);
});

test('an id collision changes photo references but keeps names, captions and camera settings',async()=>{
 const source=phone(),target=phone();
 const photo=source.photo('a'),placement={x:50,y:50,rotation:0,size:12};
 await source.save({...blank,photos:[photo]});
 const project=draft({photo,pair:photo,format:'4:5',horizontal:8,vertical:12,paper:'#ffffff',layers:[
  {...placement,kind:'text',text:'a',ink:'#000000',font:'Inter',effect:'Plano'},
  {...placement,kind:'sticker',photo,round:true},
 ]},'a');
 source.put('granea-projects/a.json',JSON.stringify(project));
 source.put('granea-rolls/queue.x/shot.json','{"name":"a"}');
 await target.save({...blank,photos:[target.photo('a',[],{pixels:'other'})]});
 const archive=await source.backup();
 await target.restore(archive);
 expect(JSON.parse(target.text('granea-projects/a.json'))).toEqual({...project,photo:'ar1',pair:'ar1',
  layers:[project.layers[0],{...project.layers[1],photo:'ar1'}]});
 expect(target.text('granea-rolls/queue.x/shot.json')).toBe('{"name":"a"}');
});

test('pending preferences and an unreadable commit marker never roll back a saved project-only restore',async()=>{
 const source=phone(),target=phone();
 const project='granea-projects/a.json',marker='granea-restore/commit.json',journal='granea-restore/journal.json';
 const photo=source.photo('a');
 await source.save({...blank,photos:[photo]});
 await target.save({...blank,photos:[target.photo('a')]});
 source.put(project,JSON.stringify(draft({photo,format:'4:5',horizontal:8,vertical:12,paper:'#ffffff',layers:[]},'Cartel')));
 const host=target.host();
 spyOn(target,'host').mockReturnValueOnce({...host,applyPreferences:()=>Promise.reject(new Error('EIO'))});
 const result=await target.restore(await source.backup());
 expect(result.kind).toBe('pending');
 expect(JSON.parse(target.text(journal)).photos).toEqual([]);
 const saved=target.text(marker),disk=target.disk();
 await expect(settleRestore({...disk,read:path=>path===marker?Promise.reject(new Error('EIO')):disk.read(path)},host,target.library)).rejects.toThrow('EIO');
 for(const invalid of ['{','null','{}']){
  target.put(marker,invalid);
  await expect(target.restart()).rejects.toThrow();
  expect(target.has(project)).toBe(true);
  expect(target.has(journal)).toBe(true);
 }
 target.put(marker,saved);
 expect((await target.restart()).outcome).toBe('finished');
 expect(target.has(project)).toBe(true);
 expect(target.has(journal)).toBe(false);
});
