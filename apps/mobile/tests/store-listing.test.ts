import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'bun:test';

test('both store listings fit their fields and avoid repeated Apple keywords',()=>{
 const listing=readFileSync(new URL('../store/listing.md',import.meta.url),'utf8');
 const locales=listing.split(/^## /m).slice(1);
 assert.equal(locales.length,2);
 for(const locale of locales){
  function field(label:string,max:number){
   const value=locale.split('### '+label+'\n\n')[1]?.split('\n\n')[0]?.trim();
   assert.ok(value&&value.length<=max,label+' '+value?.length);
   return value.toLowerCase();
  }
  const subtitle=field('App Store subtitle',30);
  const terms=field('App Store keywords',100).split(',');
  assert.equal(terms.length,new Set(terms).size);
  for(const term of terms)assert.ok(term&&!['granea',...subtitle.split(' ')].includes(term));
  field('Google Play short description',80);
 }
});
