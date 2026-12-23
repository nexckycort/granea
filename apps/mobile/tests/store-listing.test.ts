import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'bun:test';

const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
const locales=read('../store/listing.md').split(/^## /m).slice(1);
const names=['Granea: Cámara vintage','Granea: Vintage Camera'];
const linking=new Set(['de','y','con','sin','and','with','for']);

function field(locale:string,label:string,max:number){
 const value=locale.split('### '+label+'\n\n')[1]?.split(/\n\n###? /)[0]?.trim();
 assert.ok(value&&value.length<=max,label+' '+value?.length);
 return value;
}

/** Words as a store search compares them: without case, accents, or a plural ending. */
const words=(text:string)=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').split(/[^\p{L}\p{N}]+/u)
 .filter(word=>word&&!linking.has(word)).map(word=>word.replace(/s$/,''));

test('the store names are the approved ones and the app keeps its own',()=>{
 assert.deepEqual(locales.map(locale=>field(locale,'Store name',30)),names);
 const config=JSON.parse(read('../app.json')) as {expo:{name:string}};
 assert.equal(config.expo.name,'Granea');
});

test('both store listings fit their fields',()=>{
 for(const locale of locales){
  field(locale,'App Store subtitle',30);
  const keywords=field(locale,'App Store keywords',100);
  // Accents take two bytes, and Apple has documented this limit in bytes.
  assert.ok(new TextEncoder().encode(keywords).length<=100);
  assert.ok(!/\s/.test(keywords),'spaces waste keyword characters');
  field(locale,'Google Play short description',80);
  field(locale,'Description',4000);
  field(locale,'Release notes',500);
 }
});

test('no word is repeated across the App Store name, subtitle and keywords',()=>{
 for(const locale of locales){
  const all=['Store name','App Store subtitle','App Store keywords'].flatMap(label=>words(field(locale,label,100)));
  assert.deepEqual(all.filter((word,index)=>all.indexOf(word)!==index),[]);
 }
});
