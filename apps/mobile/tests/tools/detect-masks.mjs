import {mock} from 'bun:test';
import assert from 'node:assert/strict';
let native=null;
mock.module('expo',()=>({requireOptionalNativeModule:name=>{assert.equal(name,'GraneaFaceLandmarks');return native;}}));
const {canDetectHair,detectHair,maskFinder}=await import('../../src/cutout/detect-masks');
const warnings=[];
console.warn=(...text)=>warnings.push(text.join(' '));
const size={width:4,height:3},plane=value=>Array.from({length:12},()=>value);

// No native module, then a build from before segmentation existed.
for(const module of [null,{}]){
 native=module;
 assert.equal(canDetectHair(),false);
 assert.equal(await detectHair('file:///a.jpg',size),null);
 for(const base of ['subject','hair','sky'])assert.equal(await maskFinder(async()=>'file:///a.jpg',size)(base),undefined);
}

const calls=[];
native={
 segments:['person','hair','sky'],
 segmentPeople:async(...args)=>{calls.push(['people',...args]);return Uint8Array.from([...plane(240),...plane(250)]);},
 segmentSky:async(...args)=>{calls.push(['sky',...args]);return Uint8Array.from(plane(10));},
};
assert.equal(canDetectHair(),true);
const find=maskFinder(async()=>'file:///a.jpg',size);
const [subject,hair]=await Promise.all([find('subject'),find('hair')]);
await find('subject');
assert.equal(subject.confidence[0],240);
assert.equal(hair.confidence[0],250);
// A photo without sky keeps the model's answer, so colours do not turn a wall into sky.
assert.equal((await find('sky')).confidence[0],10);
assert.deepEqual(calls,[['people','file:///a.jpg',4,3],['sky','file:///a.jpg',4,3]]);

// The mask keeps the shape of the photo at the requested edge.
native.segmentPeople=async(uri,width,height)=>{calls.push([uri,width,height]);return new Uint8Array(width*height*2).fill(250);};
const large=await detectHair('file:///b.jpg',{width:4000,height:3000},512);
assert.deepEqual([large.width,large.height,large.confidence.length],[512,384,512*384]);
assert.equal((await detectHair('file:///b.jpg',{width:3000,height:4000})).height,256);
native.segmentPeople=async(uri,width,height)=>new Uint8Array(width*height*2);
assert.equal(await detectHair('file:///b.jpg',size),null);
assert.equal(await maskFinder(async()=>'file:///b.jpg',size)('subject'),undefined);

// Vision only finds people.
native={segments:['person'],segmentPeople:async()=>Uint8Array.from(plane(255))};
assert.equal(canDetectHair(),false);
assert.equal(await detectHair('file:///c.jpg',size),null);
assert.equal((await maskFinder(async()=>'file:///c.jpg',size)('subject')).confidence[0],255);
assert.equal(await maskFinder(async()=>'file:///c.jpg',size)('sky'),undefined);

// A broken scan falls back in the cutout tool and rejects for other callers.
native={segments:['person','hair','sky'],segmentPeople:async()=>{throw new Error('broken');},segmentSky:async()=>new Uint8Array(5)};
const broken=maskFinder(async()=>'file:///d.jpg',size);
assert.deepEqual([await broken('subject'),await broken('hair'),await broken('sky')],[undefined,undefined,undefined]);
assert.equal(warnings.length,2);
await assert.rejects(detectHair('file:///d.jpg',size),/broken/);
// The same when the photo for the detectors cannot be prepared.
assert.equal(await maskFinder(async()=>{throw new Error('render');},size)('subject'),undefined);

// A distinct second pass only for subjects. A confident person wins, including on older builds.
const objects=[];
native={
 segments:['person','hair','object'],
 segmentPeople:async()=>Uint8Array.from([...plane(250),...plane(0)]),
 segmentObject:async(...args)=>{
  objects.push(args);
  return Uint8Array.from([20,20,20,20,20,235,235,20,20,20,20,20]);
 },
};
const file=async()=>'file:///object.jpg';
const peopleFirst=maskFinder(file,size);
assert.equal((await peopleFirst('subject')).confidence[0],250);
assert.equal(await peopleFirst('hair'),undefined);
assert.equal(await peopleFirst('sky'),undefined);
assert.equal(objects.length,0);
assert.equal((await peopleFirst('subject')).person,true);
assert.equal((await peopleFirst('object')).confidence[5],255);
assert.equal((await peopleFirst('subject')).confidence[0],250);
assert.equal(objects.length,1);
objects.length=0;

native.segmentPeople=async()=>new Uint8Array(24);
const findObject=maskFinder(file,size);
const [first,second]=await Promise.all([findObject('subject'),findObject('subject')]);
assert.equal(first,second);
assert.equal(first.confidence[5],255);
assert.equal(first.confidence[0],0);
assert.equal(await findObject('subject'),first);
assert.deepEqual(objects,[['file:///object.jpg',4,3]]);

const controller=new AbortController();
native.segmentPeople=async()=>{controller.abort();return new Uint8Array(24);};
assert.equal(await maskFinder(file,size,controller.signal)('subject'),undefined);
assert.equal(objects.length,1);

native.segmentPeople=async()=>{throw new Error('no person detector');};
assert.equal((await maskFinder(file,size)('subject')).confidence[5],255);
native.segmentObject=async()=>{throw new Error('bad model');};
assert.equal(await maskFinder(file,size)('subject'),undefined);

// Reopening an unchanged preview reuses completed planes, not failures or an aborted scan.
let scans=0;
const reopen=(uri,shape=size,signal)=>maskFinder(async()=>uri,shape,signal,uri);
native.segmentPeople=async(_uri,w,h)=>{scans++;return new Uint8Array(w*h*2).fill(250);};
assert.equal((await reopen('one')('subject')).person,true);
assert.equal((await reopen('one')('hair')).confidence[0],250);
assert.equal(scans,1);
await reopen('one',{width:3,height:4})('subject');
await reopen('two')('subject');
await reopen('one')('subject');
assert.equal(scans,4);
const aborted=new AbortController();
const success=native.segmentPeople;
native.segmentPeople=async()=>{aborted.abort();return new Uint8Array(24).fill(245);};
assert.equal(await reopen('cancel',size,aborted.signal)('subject'),undefined);
native.segmentPeople=async()=>{throw new Error('temporary');};
assert.equal(await reopen('cancel')('subject'),undefined);
native.segmentPeople=success;
assert.equal((await reopen('cancel')('subject')).confidence[0],250);
assert.equal(scans,5);
