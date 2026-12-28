import {expect,test} from 'bun:test';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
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

test('each release submits its own artifact independently and Play uses OIDC',()=>{
 const read=(name:string)=>readFileSync(join(workflows,name+'.yml'),'utf8');
 const release=read('mobile-release');
 for(const platform of ['android','ios']){
  const job=release.split('  submit-'+platform+':')[1].split(/\n  [\w-]+:/)[0];
  expect(job).toContain('needs: build-'+platform+'\n');
  expect(job).toContain('id-token: write');
  expect(job).toContain('run_id: ${{ github.run_id }}');
  expect(job).toContain('platform: '+platform);
 }
 const submit=read('store-submit');
 expect(submit).toContain('google-github-actions/auth@');
 expect(submit).toContain('access_token_scopes: https://www.googleapis.com/auth/androidpublisher');
 expect(submit).toContain('steps.google.outputs.access_token');
 expect(submit).toContain('/tracks/internal');
 const build=read('mobile-build');
 expect(build).toContain('git ls-files -z -- modules/');
 expect(build).toContain('check-android-artifact.ts');
});

test('Quality runs every step of the local check and requires every job',()=>{
 const quality=readFileSync(join(workflows,'quality.yml'),'utf8');
 const {scripts}=JSON.parse(readFileSync(join(import.meta.dir,'../../package.json'),'utf8')) as {scripts:Record<string,string>};
 expect(scripts.check).toBe('pnpm run lint && pnpm run tc && pnpm run test && pnpm run test:lint');
 for(const step of ['lint','tc','test:lint'])expect(quality).toMatch(new RegExp(`pnpm run ${step}(?= )`));
 expect(quality).toContain("pnpm -r --filter '!@granea/mobile' --if-present run test");
 expect(quality).toContain('pnpm --filter @granea/mobile run test --shard=${{ matrix.shard }}/${{ strategy.job-total }}');
 const shards=quality.match(/shard: \[(.+)\]/)?.[1].split(', ').map(Number)??[];
 expect(shards).toEqual(shards.map((_,index)=>index+1));
 expect(shards.length).toBeGreaterThan(0);
 const jobs=[...quality.split('\njobs:\n')[1].matchAll(/^  ([\w-]+):$/gm)].map(match=>match[1]);
 expect(quality).toContain(`needs: [${jobs.filter(job=>job!=='check').join(', ')}]`);
 expect(quality).toContain('if: always()');
});

test('the Android build cache is keyed on native inputs that exist, not on the run',()=>{
 const key=readFileSync(join(workflows,'mobile-build.yml'),'utf8').match(/^\s*key: (android-native-.*)$/m)?.[1]??'';
 expect(key).not.toContain('github.run');
 const inputs=[...key.matchAll(/'(!?)([^']+)'/g)].filter(match=>!match[1]).map(match=>match[2].replace('/**',''));
 expect(inputs).toContain('apps/mobile/modules');
 expect(inputs.filter(path=>!existsSync(join(workflows,'../..',path)))).toEqual([]);
});

test('native builds skip standalone Bun tests but include the Vision check and its inputs',()=>{
 const native=readFileSync(join(workflows,'native.yml'),'utf8');
 const paths=[...native.matchAll(/^      - '([^']+)'$/gm)].map(match=>match[1]);
 function triggers(file:string){
  let included=false;
  for(const path of paths){
   if(new Bun.Glob(path.replace(/^!/, '')).match(file))included=!path.startsWith('!');
  }
  return included;
 }
 for(const file of ['tests/export-format.test.ts','tests/tools/export-formats.mjs'])
  expect(triggers('apps/mobile/'+file)).toBe(false);
 for(const file of ['src/render/engine.tsx','tests/image-quality.test.ts','tests/vision/main.swift','tests/fixtures/face.ts','assets/portrait.jpg'])
  expect(triggers('apps/mobile/'+file)).toBe(true);
});
