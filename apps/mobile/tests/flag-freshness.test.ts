import {createNexo} from '@nexckycort/nexo';
import {expect,test} from 'bun:test';
import {flagsAreStale,flagsMaxAge,watchFlags} from '../src/diagnostics/flag-freshness';

const minute=60_000,launch=1_800_000_000_000;
type Answer=()=>Promise<Response>;
const ok:Answer=()=>Promise.resolve(Response.json({flags:{}},{headers:{etag:'"1"'}}));
const unchanged:Answer=()=>Promise.resolve(new Response(null,{status:304}));
const broken:Answer=()=>Promise.resolve(new Response('',{status:503}));
const offline:Answer=()=>Promise.reject(new TypeError('Network request failed'));

/** Runs the installed SDK against a fake server and clock, launched like the app. */
async function session(first:Answer){
 let clock=launch,answer=first;
 const requests:string[]=[];
 const flags=watchFlags(()=>clock);
 const client=createNexo({
  endpoint:'https://nexo.test',publicKey:'pk_test',anonymousId:false,refreshIntervalMs:0,captureUnhandled:false,
  fetch:(async(url:string)=>{
   requests.push(new URL(url).pathname);
   return flags.passing(url,await answer());
  }) as typeof fetch,
 });
 // Joins the refresh the SDK starts by itself.
 await client.refresh();
 return {
  client,flags,
  asked:()=>requests.filter(path=>path==='/v1/flags').length,
  at:(time:number)=>{clock=launch+time;},
  answers:(next:Answer)=>{answer=next;},
  foreground:async()=>{if(flags.stale())await client.refresh();},
 };
}

test('an answer is fresh for 15 minutes and stale without one or with the clock set back',()=>{
 expect(flagsAreStale(undefined,launch)).toBe(true);
 expect(flagsAreStale(launch,launch)).toBe(false);
 expect(flagsAreStale(launch,launch+flagsMaxAge-1)).toBe(false);
 expect(flagsAreStale(launch,launch+flagsMaxAge)).toBe(true);
 expect(flagsAreStale(launch,launch-1)).toBe(true);
});

test('ten returns within 15 minutes of launch add no request, where each one used to',async()=>{
 const before=await session(ok),after=await session(ok);
 try{
  for(let visit=1;visit<=10;visit++){
   before.at(visit*80_000);after.at(visit*80_000);
   await before.client.refresh();
   await after.foreground();
  }
  expect(before.asked()).toBe(11);
  expect(after.asked()).toBe(1);
 }finally{before.client.close();after.client.close();}
});

test('a stale answer is asked again, and an unchanged one counts as an answer',async()=>{
 const run=await session(ok);
 try{
  run.answers(unchanged);
  run.at(15*minute);
  await run.foreground();
  expect(run.asked()).toBe(2);
  run.at(29*minute);
  await run.foreground();
  expect(run.asked()).toBe(2);
  run.at(30*minute);
  await run.foreground();
  expect(run.asked()).toBe(3);
 }finally{run.client.close();}
});

test('a launch without network or with a failing server tries again on every return until it works',async()=>{
 for(const failure of [offline,broken]){
  const run=await session(failure);
  try{
   run.at(1000);
   await run.foreground();
   expect(run.asked()).toBe(2);
   run.answers(ok);
   run.at(2000);
   await run.foreground();
   run.at(3000);
   await run.foreground();
   expect(run.asked()).toBe(3);
  }finally{run.client.close();}
 }
});

test('a clock set back asks again',async()=>{
 const run=await session(ok);
 try{
  run.at(-minute);
  await run.foreground();
  expect(run.asked()).toBe(2);
  await run.foreground();
  expect(run.asked()).toBe(2);
 }finally{run.client.close();}
});

test('a report or a message does not count as an answer about the flags',async()=>{
 const run=await session(offline);
 try{
  run.answers(()=>Promise.resolve(Response.json({id:'1'})));
  run.client.captureException(new Error('x'));
  await run.client.flush();
  await run.client.reportBug({message:'Hola'});
  expect(run.flags.stale()).toBe(true);
 }finally{run.client.close();}
});
