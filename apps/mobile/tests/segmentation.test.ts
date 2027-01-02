import {expect,test} from 'bun:test';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {createCanvasKit} from './fixtures/canvaskit';
import {convincing,objectMask,readPlanes,type ConfidenceMask} from '../src/cutout/confidence';
import {baseOf,fitEdge,hasMarks,noEdits,sideOf,targets,togglePoint,type Base,type Point} from '../src/cutout/cutout-model';
import type {Raster} from '../src/cutout/mask-math';
import {maskEdge,segmentation} from '../src/cutout/segment';

const CK=await createCanvasKit();

function decode(file:string):Raster{
 const image=CK.MakeImageFromEncoded(readFileSync(path.join(import.meta.dir,file)))!;
 const size=fitEdge(image.width(),image.height(),maskEdge),surface=CK.MakeSurface(size.width,size.height)!,mipmaps=image.makeCopyWithDefaultMipmaps();
 surface.getCanvas().drawImageRectOptions(mipmaps,CK.XYWHRect(0,0,image.width(),image.height()),CK.XYWHRect(0,0,size.width,size.height),CK.FilterMode.Linear,CK.MipmapMode.Linear);
 const pixels=surface.makeImageSnapshot().readPixels(0,0,{...size,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB}) as Uint8Array;
 surface.delete();mipmaps.delete();image.delete();
 return {...size,pixels};
}
/** What the bundled models answer for the sample photos, recorded with MediaPipe 1.5.0. */
function recorded(name:string):ConfidenceMask{
 const {width,height,pixels}=decode(`fixtures/segmentation/${name}.png`);
 return {width,height,confidence:Uint8Array.from({length:width*height},(_,i)=>pixels[i*4]!)};
}
function segment(photo:Raster,base:Base,points:Point[]=[],detected?:ConfidenceMask){
 const steps=segmentation(photo,base,points,null,detected);
 for(;;){const step=steps.next();if(step.done)return step.value;}
}
const inside=(photo:Raster,mask:Uint8Array,x:number,y:number)=>mask[Math.floor(y*photo.height)*photo.width+Math.floor(x*photo.width)]!>128;
const portrait=decode('../assets/portrait.jpg'),person=decode('../assets/person.jpg'),city=decode('../assets/city.jpg');

test('a person is kept whole without the sea behind her',()=>{
 const result=segment(person,'subject',[],recorded('person-person'));
 for(const [x,y] of [[.5,.25],[.5,.5],[.5,.8]] as const)expect(inside(person,result.mask,x,y)).toBe(true);
 for(const [x,y] of [[.2,.45],[.8,.45],[.1,.9],[.5,.05]] as const)expect(inside(person,result.mask,x,y)).toBe(false);
 expect(result).toMatchObject({doubtful:false,detected:true});
 // Colour alone also selects the sea here and says so.
 expect(segment(person,'subject')).toMatchObject({doubtful:true,detected:false});
});

test('hair is separated from the face, the clothes and the background',()=>{
 const result=segment(portrait,'hair',[],recorded('portrait-hair'));
 for(const [x,y] of [[.4,.15],[.17,.55]] as const)expect(inside(portrait,result.mask,x,y)).toBe(true);
 for(const [x,y] of [[.68,.42],[.5,.85],[.05,.1]] as const)expect(inside(portrait,result.mask,x,y)).toBe(false);
 expect(result.doubtful).toBe(false);
 const whole=segment(portrait,'subject',[],recorded('portrait-person'));
 expect(whole.coverage).toBeGreaterThan(result.coverage*2);
});

test('the sky follows the horizon, the building and the person in front of it',()=>{
 const sky=segment(person,'sky',[],recorded('person-sky')),town=segment(city,'sky',[],recorded('city-sky'));
 expect([.05,.2].map(y=>inside(person,sky.mask,.2,y))).toEqual([true,true]);
 expect(inside(person,sky.mask,.5,.27)).toBe(false);
 expect(inside(person,sky.mask,.8,.4)).toBe(false);
 // The haze over the city is not blue, which used to make every result doubtful.
 expect(inside(city,town.mask,.2,.6)).toBe(true);
 expect(inside(city,town.mask,.65,.6)).toBe(false);
 expect([sky.doubtful,town.doubtful]).toEqual([false,false]);
});

test('points correct a confident model',()=>{
 const mask=recorded('person-person');
 const result=segment(person,'subject',[{x:.5,y:.75,include:false},{x:.8,y:.45,include:true}],mask);
 expect(inside(person,result.mask,.5,.75)).toBe(false);
 expect(inside(person,result.mask,.8,.45)).toBe(true);
 expect(inside(person,result.mask,.5,.25)).toBe(true);
});

test('hair without a model starts empty and grows from points',()=>{
 expect(segment(person,'hair')).toMatchObject({coverage:0,detected:false});
 const marked=segment(person,'hair',[{x:.5,y:.35,include:true}]);
 expect(inside(person,marked.mask,.5,.35)).toBe(true);
 expect(marked.coverage).toBeLessThan(.2);
});

test('weak answers on photos without people are not trusted',()=>{
 expect(['person-person','person-hair','portrait-person','portrait-hair'].map(name=>convincing(recorded(name)))).toEqual([true,true,true,true]);
 expect(['waves-person','waves-hair'].map(name=>convincing(recorded(name)))).toEqual([false,false]);
});

test('native results are checked before use',()=>{
 const size={width:3,height:2};
 expect(readPlanes(Uint8Array.from({length:12},(_,i)=>i),size).map(plane=>[...plane.confidence])).toEqual([[0,1,2,3,4,5],[6,7,8,9,10,11]]);
 for(const value of [undefined,null,[1,2,3,4,5,6],new Uint8Array(0),new Uint8Array(7)])expect(()=>readPlanes(value,size)).toThrow();
});

test('hair has marks of its own',()=>{
 expect(targets.map(baseOf)).toEqual(['subject','hair','sky','subject']);
 expect([sideOf('Cabello',true),sideOf('Cabello',false)]).toEqual([1,-1]);
 const edits=togglePoint(noEdits,'hair',{x:.5,y:.5,include:true},{x:.1,y:.1});
 expect([edits.hair.current.points.length,edits.subject.current.points.length]).toEqual([1,0]);
});

test('detection runs each model once, survives failures and reports missing support',()=>{
 const result=Bun.spawnSync([process.execPath,path.join(import.meta.dir,'tools/detect-masks.mjs')]);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});

test('the native module bundles its models and offers what JavaScript asks for',()=>{
 const module=path.join(import.meta.dir,'../modules/granea-face-landmarks');
 const read=(file:string)=>readFileSync(path.join(module,file),'utf8');
 const android=read('android/src/main/java/cc/evuo/granea/face/GraneaFaceLandmarksModule.kt'),ios=read('ios/GraneaFaceLandmarksModule.swift');
 for(const name of ['Constant("segments")','AsyncFunction("segmentPeople")','AsyncFunction("segmentObject")'])for(const source of [android,ios])expect(source).toContain(name);
 expect(android).toContain('AsyncFunction("segmentSky")');
 expect(android).toContain('listOf("person", "hair", "sky", "object")');
 expect(ios).toContain('["person", "object"]');
 expect(read('ios/GraneaFaceLandmarks.podspec')).toContain('GraneaSubject.mlmodel');
 expect(existsSync(path.join(module,'ios/GraneaSubject.mlmodel'))).toBe(true);
 const models=[...read('android/src/main/java/cc/evuo/granea/face/PhotoSegmenter.kt').matchAll(/"(\w+\.tflite)"/g)].map(match=>match[1]!);
 expect(models).toEqual(['selfie_multiclass.tflite','subject.tflite','sky.tflite','depth.tflite']);
 for(const model of models){
  expect(existsSync(path.join(module,'android/src/main/assets',model))).toBe(true);
  expect(read('models/README.md')).toContain(model);
 }
});

test('the object detector finds the building, leaves the sky out and accepts corrections',()=>{
 const object=objectMask([recorded('city-object')]);
 expect(object).toBeDefined();
 const result=segment(city,'subject',[],object);
 expect(result.detected).toBe(true);
 expect(inside(city,result.mask,.65,.6)).toBe(true);
 expect(inside(city,result.mask,.2,.6)).toBe(false);
 const corrected=segment(city,'subject',[{x:.65,y:.6,include:false}],object);
 expect(inside(city,corrected.mask,.65,.6)).toBe(false);
 expect(objectMask([recorded('waves-object')])).toBeUndefined();
});

test('a weak, flat, empty, nearly full or malformed saliency map falls back to color',()=>{
 const plane=(...values:number[])=>({width:values.length,height:1,confidence:Uint8Array.from(values)});
 const good=plane(0,255);
 expect(objectMask([])).toBeUndefined();
 expect(objectMask([good,good])).toBeUndefined();
 for(const bad of [plane(0,180),plane(210,255),plane(0,0),plane(0,...Array(30).fill(255)),plane(255,...Array(150).fill(0))]){
  expect(objectMask([bad])).toBeUndefined();
 }
});

test('switching to the main object preserves corrections for the person and the background',()=>{
 const mark={x:.3,y:.4,include:true};
 const object=togglePoint(noEdits,'object',mark,{x:.1,y:.1});
 expect(hasMarks(object)).toBe(true);
 const changed=togglePoint(object,baseOf('Fondo'),{...mark,include:false},{x:.1,y:.1});
 expect(changed.object.current.points).toEqual([mark]);
 expect(changed.subject.current.points).toEqual([{...mark,include:false}]);
});
