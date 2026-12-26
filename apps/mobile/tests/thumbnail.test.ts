import {expect,test} from 'bun:test';
import {createThumbnailFailures,thumbnailUri} from '../src/library/thumbnail-source';

const photo={thumb:'thumb.jpg',preview:'preview.jpg'};
const none=()=>false;

test('a frame shows the thumbnail, then the preview, then nothing',()=>{
 expect(thumbnailUri(photo,undefined,none)).toBe('thumb.jpg');
 expect(thumbnailUri(photo,'thumb.jpg',none)).toBe('preview.jpg');
 expect(thumbnailUri(photo,'preview.jpg',none)).toBeNull();
 expect(thumbnailUri({preview:'preview.jpg'},undefined,none)).toBe('preview.jpg');
});

test('the failure of a file that was replaced does not hide the new one',()=>{
 expect(thumbnailUri(photo,'old-thumb.jpg',none)).toBe('thumb.jpg');
 expect(thumbnailUri(photo,'old-preview.jpg',none)).toBe('thumb.jpg');
});

test('a thumbnail that failed earlier is skipped, and the list of failures stays bounded',()=>{
 const failures=createThumbnailFailures(2);
 failures.add('thumb.jpg');
 expect(thumbnailUri(photo,undefined,failures.has)).toBe('preview.jpg');
 expect(thumbnailUri({thumb:'thumb-2.jpg',preview:'preview-2.jpg'},undefined,failures.has)).toBe('thumb-2.jpg');
 failures.add('b.jpg');
 failures.add('c.jpg');
 expect(failures.has('thumb.jpg')).toBe(false);
 expect(failures.has('c.jpg')).toBe(true);
});

test('the frame falls back, reports once, and gives each file its own view',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/thumbnail.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
