import {expect,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const workflows=join(import.meta.dir,'../../.github/workflows');

function unpinnedActions(source:string){
 return [...source.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)]
  .map(match=>match[1])
  .filter(action=>!action.startsWith('./')&&!/@[0-9a-f]{40}$/.test(action));
}

test('unpinnedActions accepts commit SHAs and local actions',()=>{
 expect(unpinnedActions('    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n    - uses: ./.github/actions/setup')).toEqual([]);
});

test('unpinnedActions rejects tags and branches',()=>{
 expect(unpinnedActions('    - uses: actions/checkout@v7\n      uses: owner/action@main')).toEqual(['actions/checkout@v7','owner/action@main']);
});

test('workflows pin third-party actions to a commit SHA',()=>{
 const found=readdirSync(workflows).filter(name=>/\.ya?ml$/.test(name))
  .flatMap(name=>unpinnedActions(readFileSync(join(workflows,name),'utf8')).map(action=>`${name}: ${action}`));
 expect(found).toEqual([]);
});
