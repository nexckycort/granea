import {expect,test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {peopleCopy} from '../src/i18n/people-copy.ts';
import {decodeFace,pickFace,type Face} from '../src/makeup/face.ts';
import {faceBox,maxPeople,personIndex,pickPeople,portraitFrame} from '../src/makeup/people.ts';
import {frontalFace} from './fixtures/face.ts';

/** The fixture face scaled and moved so its centre lands on `x`, `y`. */
function person(x:number,y:number,scale:number):Face{
 const line=(contour:number[])=>contour.map((value,index)=>(value-.5)*scale+(index%2?y:x));
 return decodeFace({outline:line(frontalFace.outline),lipsOuter:line(frontalFace.lipsOuter),lipsInner:line(frontalFace.lipsInner),
  eyes:frontalFace.eyes.map(line),brows:frontalFace.brows.map(line),noseBridge:line(frontalFace.noseBridge),noseBase:line(frontalFace.noseBase)})!;
}
const native=(face:Face)=>{
 const {x,y,width,height}=faceBox(face);
 return {bounds:[x-width/2,y-height/2,width,height],outline:[face.outline],lipsOuter:[face.lipsOuter],lipsInner:[face.lipsInner],
  eyes:face.eyes.map(eye=>[eye]),brows:face.brows.map(brow=>[brow]),noseBridge:[face.noseBridge],noseBase:[face.noseBase]};
};
const left=person(.2,.5,.3),middle=person(.5,.5,.5),right=person(.8,.4,.2);

test('people are listed from left to right and incomplete faces are dropped',()=>{
 const result={faces:[native(right),{...native(middle),lipsOuter:[[]]},native(middle),null,native(left)]};
 expect(pickPeople(result)).toEqual([left,middle,right]);
 expect(pickFace(result)).toEqual(middle);
 expect(pickPeople({faces:[]})).toEqual([]);
 expect(pickPeople(undefined)).toEqual([]);
});

test('a crowd keeps its largest faces',()=>{
 const crowd=Array.from({length:maxPeople+2},(_,index)=>person(.05+index*.08,.5,.1+index*.01));
 expect(pickPeople({faces:crowd.map(native)})).toEqual(crowd.slice(2));
});

test('the stored face is matched to the nearest person, even after a slightly different scan',()=>{
 const people=[left,middle,right];
 expect(people.map(face=>personIndex(people,face))).toEqual([0,1,2]);
 expect(personIndex(people,person(.21,.51,.29))).toBe(0);
 expect(personIndex(people,person(.8,.9,.2))).toBe(-1);
 expect(personIndex([],left)).toBe(-1);
});

test('a portrait centres the face without distorting the photo',()=>{
 const frame=portraitFrame(right,1200,800,44),box=faceBox(right);
 expect(frame.width/frame.height).toBeCloseTo(1.5);
 expect(frame.x+box.x*frame.width).toBeCloseTo(22);
 expect(frame.y+box.y*frame.height).toBeCloseTo(22);
 expect(Math.max(box.width*frame.width,box.height*frame.height)).toBeLessThan(44);
});

test('both platforms expose the people scan with the shared limit',()=>{
 const module=join(import.meta.dir,'../modules/granea-face-landmarks');
 const android=readFileSync(join(module,'android/src/main/java/cc/evuo/granea/face/GraneaFaceLandmarksModule.kt'),'utf8');
 const ios=readFileSync(join(module,'ios/GraneaFaceLandmarksModule.swift'),'utf8');
 for(const source of [android,ios])for(const name of ['detect','detectPeople'])expect(source).toContain(`AsyncFunction("${name}")`);
 expect(android).toContain(`MAX_PEOPLE = ${maxPeople}\n`);
});

test('the person picker is translated',()=>{
 const source=readFileSync(join(import.meta.dir,'../src/makeup/person-picker.tsx'),'utf8');
 const keys=[...source.matchAll(/\bt\('([^']+)'/g)].map(match=>match[1]!);
 expect(keys.sort()).toEqual(Object.keys(peopleCopy).sort());
});
