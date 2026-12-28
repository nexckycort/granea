import {expect,test} from 'bun:test';
import {cropChoices,framedFormats} from '../src/camera/capture-format';
import {templateBoard} from '../src/collage/composition';
import {redesign} from '../src/collage/designs';
import {decodeProject,encodeProject} from '../src/collage/project-codec';
import {blurredEdge} from '../src/retouch/hair-mask';
import {neighbor} from '../src/retouch/rebuild';

test('every camera framing can be selected again after a square crop',()=>{
 for(const format of framedFormats){
  const choices=cropChoices('1:1',format);
  expect(choices.items).toContain(format);
  expect(choices.crop(format)).toBe(format);
 }
});

test('replacing one page can reach the project limit but never invalidate a saved board',()=>{
 const board={...templateBoard(0,'4:5'),pages:999};
 const target=templateBoard(12,'4:5');
 const full=redesign(board,0,target);
 expect(full.pages).toBe(1000);
 const raw=encodeProject({board:full,kind:'free',name:'QA',updated:1,scale:1});
 const saved=decodeProject(raw,'file:///').board;
 expect(redesign(saved,0,target)).toBe(saved);
});

test('patch refinement never crosses from the right margin to the next left margin',()=>{
 const sides=(p:number)=>[0,1,2,3].map(side=>neighbor(p,4,side));
 expect(sides(7)).toEqual([-1,6,11,3]);
 expect(sides(8)).toEqual([9,-1,12,4]);
 expect(sides(6)).toEqual([7,5,10,2]);
});

test('camera flash, split view and the roll cover retain their native view contracts',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/camera-cover.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});

test('opposite edges of a vertical hair strip never contribute a false seam',()=>{
 const mask=Uint8Array.from({length:24},(_,i)=>i%4===0?1:0);
 const features=new Float32Array(mask.length*3);
 // The real edge has a contrast between columns 0 and 2. A row wrap would compare columns 2 and 1.
 for(let i=0;i<mask.length;i+=4)features[i*3]=1;
 expect(blurredEdge(mask,features,new Uint8Array(mask.length),4)).toBe(0);
});
