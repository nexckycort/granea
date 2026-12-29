import {expect,test} from 'bun:test';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const workflows=join(import.meta.dir,'../../.github/workflows');
const read=(name:string)=>readFileSync(join(workflows,name+".yml"),"utf8");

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
 const release=read('mobile-release');
 for(const platform of ['android','ios']){
  const job=release.split('  submit-'+platform+':')[1].split(/\n  [\w-]+:/)[0];
  expect(job).toContain('needs: build-'+platform+'\n');
  if(platform==='android'){
   expect(job).toContain('inputs[run_id]=$GITHUB_RUN_ID');
   expect(job).toContain('inputs[platform]=android');
   expect(job).toContain('store-submit.yml/dispatches');
   expect(job).toContain('success) exit 0');
   continue;
  }
  expect(job).toContain('run_id: ${{ github.run_id }}');
  expect(job).toContain('platform: '+platform);
 }
 expect(release).toContain('  push:\n    branches: [main]');
 expect(release).toContain("inputs.mode || 'auto'");
 expect(release).toContain("inputs.platform || 'all'");
 const submit=read('store-submit');
 expect(submit).toContain('.event == "push"');
 expect(submit).toContain('id-token: write');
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

test('only submitted native fingerprints can receive mobile updates',()=>{
 const script=join(workflows,'../../scripts/release/mobile-mode.sh');
 for(const platform of ['android','ios']){
  const hash='a'.repeat(40);
  const tag='mobile-'+platform+'-build/'+hash;
  const reason=platform==='ios'?'expoAutolinkingIos':'expoAutolinkingAndroid';
  const sources=[{id:'expoConfig'},{reasons:[reason]},...['plugins','modules','../../patches'].map(filePath=>({filePath,hash}))];
  function route(mode:string,refs:string,inputs=sources,deployment=""){
   const result=Bun.spawnSync(['bash','-c',`
    gh(){
     case "$2" in
      */deployments/42/statuses) printf '[{"state":"%s"}]' "$DEPLOYMENT" ;;
      */deployments\\?*) printf '[{"id":42,"environment":"granea-internal","task":"%s"}]' "$TASK" ;;
      *) printf '%s' "$REFS" ;;
     esac
    }
    source "$1" "$2" "$3" /dev/stdin
   `,'test',script,platform,mode],{
    env:{...process.env,REFS:refs,TASK:tag.replace('/','-'),DEPLOYMENT:deployment,GITHUB_REPOSITORY:'test/granea'},
    stdin:Buffer.from(JSON.stringify({hash,sources:inputs})),
   });
   return result.success?result.stdout.toString().trim():null;
  }
  const submitted=JSON.stringify([{ref:'refs/tags/'+tag}]);
  expect(route('auto','[]')).toBe(platform+'=build\n'+platform+'_tag='+tag);
  expect(route('auto','[]',sources,'success')).toBe(platform+'=update\n'+platform+'_tag=');
  expect(route('auto','[]',sources,'failure')).toBe(platform+'=build\n'+platform+'_tag='+tag);
  expect(route('auto',submitted)).toBe(platform+'=update\n'+platform+'_tag=');
  expect(route('build',submitted)).toBe(platform+'=build\n'+platform+'_tag=');
  expect(route('update','[]')).toBeNull();
  expect(route('auto',submitted,sources.slice(1))).toBeNull();
  expect(route('auto',submitted,sources.slice(0,-1))).toBeNull();
 }
});

test('the OTA job publishes the selected platforms before tagging the release',()=>{
 const release=read('mobile-release');
 const job=(id:string)=>release.split('\n  '+id+':')[1].split(/\n  [\w-]+:/)[0];
 expect(job('decide')).not.toContain('eas update ');
 const publish=job('publish-update');
 expect(publish).toContain('needs: decide');
 expect(publish).toContain("needs.decide.outputs.android == 'update' || needs.decide.outputs.ios == 'update'");
 expect(publish).toContain('eas update --platform "$target" --channel production');
 expect(publish).not.toContain('contents: write');
 expect(publish).toContain("if: steps.revision.outputs.current == 'true'");
 expect(publish).toContain("if: steps.publish.outputs.published == 'true'");
 expect(job('record-update')).toContain("if: needs.publish-update.outputs.published == 'true'");
 expect(job('record-update')).toContain('needs: publish-update');
});

test('only a confirmed newer mobile change skips OTA without failing',()=>{
 const script=join(workflows,'../../scripts/release/ota-revision.sh');
 function check(response:unknown,exit=0){
  const result=Bun.spawnSync(['bash','-c',`
   gh(){ cat; return "$API_EXIT"; }
   GITHUB_OUTPUT=$(mktemp)
   trap 'rm -f "$GITHUB_OUTPUT"' EXIT
   source "$1" >/dev/null
   cat "$GITHUB_OUTPUT"
  `,'test',script],{
   env:{...process.env,GITHUB_SHA:'abc',GITHUB_REPOSITORY:'test/granea',
    GITHUB_STEP_SUMMARY:'/dev/null',API_EXIT:String(exit)},
   stdin:Buffer.from(JSON.stringify(response)),
  });
  return result.success?result.stdout.toString().split('\n')[0]:null;
 }
 const unrelated={filename:'apps/landing/index.html'};
 const ahead=(...files:unknown[])=>({status:'ahead',files});
 expect(check({status:'identical'})).toBe('current=true');
 expect(check(ahead(unrelated))).toBe('current=true');
 expect(check(ahead({filename:'apps/mobile/src/app/captures.tsx'}))).toBe('current=false');
 expect(check(ahead({...unrelated,previous_filename:'packages/lib/index.ts'}))).toBe('current=false');
 expect(check(ahead(...Array(300).fill(unrelated)))).toBeNull();
 expect(check({status:'ahead'})).toBeNull();
 expect(check({status:'diverged'})).toBeNull();
 expect(check({status:'identical'},1)).toBeNull();
});
