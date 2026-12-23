import {beforeEach,expect,mock,test} from 'bun:test';
import {cache,disk,documents,fakeFileSystem,put} from './fixtures/fake-files';

await mock.module('expo-file-system',()=>fakeFileSystem);
const {clearStaleCache,discardPicked}=await import('../src/lib/picked-files');
beforeEach(()=>disk.clear());
const left=()=>[...disk.keys()].sort();

test('delete only copies that the system pickers left in the cache',()=>{
 const copies=[cache+'ImagePicker/a.jpg',cache+'DocumentPicker/b.cube'];
 const others=[cache+'granea-c.jpg',documents+'granea-photos/d.jpg','file:///sdcard/ImagePicker/e.jpg','content://media/ImagePicker/f'];
 for(const uri of [...copies,...others])put(uri);
 // The system can name the cache by another path.
 discardPicked('file:///private/data/cache/ImagePicker/a.jpg',copies[1],...others,cache+'ImagePicker/missing.jpg');
 expect(left()).toEqual([...others].sort());
});

test('clear day-old leftovers and keep recent files, the library and unknown files',()=>{
 const now=Date.now(),old=now-25*60*60*1000;
 const stale=['granea-a.jpg','creative-b.png','ImagePicker/c.heic','DocumentPicker/d.dng','ImageManipulator/e.jpg'];
 for(const name of stale)put(cache+name,'',old);
 const kept=[cache+'ImagePicker/recent.jpg',cache+'other.bin',cache+'http-cache/f',documents+'granea-photos/g.jpg'];
 put(kept[0],'',now);
 for(const uri of kept.slice(1))put(uri,'',old);
 clearStaleCache(now);
 expect(left()).toEqual([...kept].sort());
});
