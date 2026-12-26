import {createNexo} from '@nexckycort/nexo';
import {expect,test} from 'bun:test';
import {recapBannerFlag,recapBannerDefault} from '../src/library/recap-banner';
import {recap,templateBoard} from '../src/collage/composition';

test('Nexo can hide and restore the banner independently of reporting and the template',async()=>{
 let value:boolean|undefined;
 const client=createNexo({
  endpoint:'https://nexo.test',publicKey:'pk_test',anonymousId:false,refreshIntervalMs:0,
  captureUnhandled:false,reportErrors:false,
  fetch:((_url:string)=>Promise.resolve(Response.json({flags:{'recap-2026-banner':value}}))) as typeof fetch,
 });
 const banner=()=>client.getFlag(recapBannerFlag,recapBannerDefault);
 try{
  await client.refresh();
  expect(banner()).toBe(true);
  value=false;
  await client.refresh();
  expect(banner()).toBe(false);
  expect(templateBoard(recap,'4:5').items).toHaveLength(12);
  value=true;
  await client.refresh();
  expect(banner()).toBe(true);
 }finally{client.close();}
});
