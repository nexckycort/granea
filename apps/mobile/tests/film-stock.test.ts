import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {expect,test} from 'bun:test';
import cubes from './fixtures/film-cubes.json';
import {filmSources} from './fixtures/film-sources';
import vectors from './fixtures/film-vectors.json';
import {cameraEdit,cameras,decodeCameraPreferences,makeNegative} from '../src/camera/analog-camera';
import {filmLayers,filmName,loadFilm,optics,stocks} from '../src/camera/film';
import {redevelop,redevelopAlbum,startingLook} from '../src/camera/redevelop';
import {decodeEdit} from '../src/editor/edit-codec';
import {freshEdit,pastedEdit,scaleRecipe,type Photo,type Recipe} from '../src/editor/model';
import {filmDeveloper,filmTable} from '../src/film/film-table';
import {changeFilm,filmForPhoto} from '../src/film/stock-layers';
import {filmIds,filmPush,filmStocks,pushRange,stockGrain,stockHalation,stockOf,type FilmId} from '../src/film/stocks';
import {translators} from '../src/i18n/copy';
import {layerPasses,validateLayers,type EffectLayer} from '../src/layers/layers';
import {blank,decodeLibrary,encodeLibrary,libraryVersion} from '../src/library/library-codec';
import {decodePresetQr,encodePresetQr} from '../src/presets/preset-qr';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';

const reference=<T>(films:Record<string,T>,id:FilmId)=>films[id]!;
const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const stock=(film:unknown,amount=0):Record<string,unknown>=>({id:'f',type:'film-stock',amount,intensity:100,enabled:true,film});
const photo=(id='a'):Photo=>({id,uri:id+'.jpg',preview:'p.jpg',name:id,width:40,height:30,created:0,favorite:false,edit:freshEdit(),history:[]});
/** Films whose published values were changed on purpose, so the published numbers no longer describe them. */
const adapted:readonly FilmId[]=['Guacamaya 50'];
const published=filmStocks.filter(film=>!adapted.includes(film.id));
let count=0;
const id=()=>'n'+count++;

test('the math agrees with the published vectors at normal, pushed and pulled development',()=>{
 for(const {id:film,kind} of published)for(const [index,stops] of vectors.stops.entries()){
  const expected=reference<number[][]>(vectors.films,film)[index]!;
  const {develop,grey,weights}=filmDeveloper(film,stops);
  const rgb=Float32Array.from(vectors.inputs);
  if(kind!=='mono')develop(rgb);
  else for(let i=0;i<rgb.length;i+=3)rgb.fill(grey(linear(rgb[i]!)*weights[0]+linear(rgb[i+1]!)*weights[1]+linear(rgb[i+2]!)*weights[2]),i,i+3);
  const worst=rgb.reduce((top,value,i)=>Math.max(top,Math.abs(value-expected[i]!)),0);
  assert.ok(worst<.001,`${film} at ${stops} is off by ${worst}`);
 }
});

test('the sRGB tables agree with the published cubes',()=>{
 for(const {id:film} of published){
  const table=filmTable(film,0,33),expected=reference<number[]>(cubes.films,film);
  const differences=cubes.cells.flatMap((cell,i)=>[0,1,2].map(c=>Math.abs(table[cell*4+c]!-expected[i*3+c]!)));
  const mean=differences.reduce((a,b)=>a+b,0)/differences.length;
  assert.ok(mean<.7,`${film} is off by ${mean} levels on average`);
  // Colors at the edge of the gamut keep a rounding of their encoded curve that dark channels make larger.
  assert.ok(differences.filter(value=>value>2).length/differences.length<.05,film);
 }
});

test('the smaller table of the app keeps every film smooth and close to the large one',()=>{
 for(const film of filmIds){
  const small=filmTable(film),large=filmTable(film,0,49);
  let sum=0;
  // Every third point of the small table is also in the large one.
  for(let k=0;k<25;k++)for(let j=0;j<25;j++)for(let i=0;i<25;i++)for(let c=0;c<3;c++)
   sum+=Math.abs(small[((k*25+j)*25+i)*4+c]!-large[((k*2*49+j*2)*49+i*2)*4+c]!);
  assert.ok(sum/25**3/3<.01,film);
  const greys=Array.from({length:25},(_,i)=>small[(i*25+i)*100+i*4+1]!);
  assert.ok(greys.every((value,i)=>i===0||value>=greys[i-1]!-1),film+' reverses a grey ramp');
 }
});

test('Guacamaya 50 stays vivid without turning skin orange',()=>{
 const develop=(film:FilmId,color:readonly number[])=>{
  const rgb=Float32Array.from(color,value=>value/255);
  filmDeveloper(film).develop(rgb);
  return [...rgb].map(value=>value*255);
 };
 const saturation=(color:readonly number[])=>1-Math.min(...color)/Math.max(...color);
 // With the published values these tones reached .76, .92 and 1.
 for(const [skin,limit] of [[[180,128,98],.72],[[130,86,62],.89],[[82,54,42],.97]] as const)
  assert.ok(saturation(develop('Guacamaya 50',skin))<limit,`${skin.join()} has ${saturation(develop('Guacamaya 50',skin))}`);
 for(const color of [[70,120,50],[90,140,200]])for(const film of ['Rocío 100','Carnaval 100'] as const)
  assert.ok(saturation(develop('Guacamaya 50',color))>saturation(develop(film,color)),film);
});

test('films are clearly different, and black and white ones have no color',()=>{
 const tables=filmIds.map(film=>filmTable(film));
 for(const [a,first] of tables.entries())for(const [b,second] of tables.entries()){
  if(b<=a)continue;
  let sum=0;
  for(let i=0;i<first.length;i++)sum+=Math.abs(first[i]!-second[i]!);
  assert.ok(sum/(first.length*.75)>2,`${filmIds[a]} and ${filmIds[b]} look alike`);
 }
 for(const [index,{kind}] of filmStocks.entries())if(kind==='mono'){
  const table=tables[index]!;
  for(let i=0;i<table.length;i+=4)if(table[i]!==table[i+1]||table[i]!==table[i+2])assert.fail('a black and white film has color');
 }
});

test('push and pull stay whole and inside what each film allows',()=>{
 for(const film of filmIds){
  const {min,max}=pushRange(film);
  assert.ok(min<=0&&min>=-2&&max>=1&&max<=3,film);
  assert.deepEqual([filmPush(film,-9),filmPush(film,9),filmPush(film,'x'),filmPush(film,NaN),filmPush(film,1.4)],[min,max,0,0,1]);
 }
 // Pushing raises the contrast, and pulling lowers it.
 const range=(push:number)=>{const {grey}=filmDeveloper('Carbón 400',push);return grey(.5)-grey(.05);};
 assert.ok(range(2)>range(0)&&range(0)>range(-1));
 assert.ok(stockGrain('Carbón 400',2)>stockGrain('Carbón 400'));
});

test('a layer stores the film and its development, and unknown films are dropped',()=>{
 const [layer,...rest]=validateLayers([{...stock('Neón 800',7),table:[1,2,3],lut:{size:2}},{...stock('Kodachrome 64'),id:'b'},{...stock(undefined),id:'c'},{...stock(3),id:'d'}]);
 assert.deepEqual(rest,[]);
 assert.deepEqual(layer,{...stock('Neón 800',2)} as unknown as EffectLayer);
 assert.ok(JSON.stringify(layer).length<120);
 assert.deepEqual(layerPasses([layer!],10,10),[{kind:'film',film:'Neón 800',push:2,strength:100}]);
 assert.equal(filmPush('Guacamaya 50',-2),0);
 // Other layers never gain a film.
 assert.ok(!('film' in validateLayers([{id:'g',type:'grain',amount:4,film:'Neón 800'}])[0]!));
});

test('version 15 libraries open unchanged and version 16 keeps films in photos, history and presets',()=>{
 assert.equal(libraryVersion,16);
 const classic=['Sol 100','Cine 800','Plata 320','Digi 2003','Digi 2007'].map((film,index)=>makeNegative(photo(String(index)),{profile:'field',seed:4,exposure:0,temperature:0,film:film as 'Sol 100'}));
 const {library:before,dropped}=decodeLibrary(JSON.stringify({...blank,version:15,photos:classic}),'file:///documents/');
 assert.equal(dropped,0);
 assert.deepEqual(before.photos.map(item=>[item.edit.layers,item.cameraLook]),classic.map(item=>[item.edit.layers,item.cameraLook]));
 const shot=makeNegative(photo('new'),{profile:'field',seed:4,exposure:0,temperature:0,film:'Neón 800',push:1,halation:22});
 const edit={...freshEdit(),layers:filmForPhoto('Ocaso 400',id)};
 const [saved]=[decodeLibrary(encodeLibrary({...blank,photos:[shot],recipes:[{id:'r',name:'R',description:'',edit}]}),'file:///documents/')];
 assert.equal(saved.dropped,0);
 assert.deepEqual(saved.library.photos[0]!.edit.layers,shot.edit.layers);
 assert.deepEqual(saved.library.photos[0]!.history.at(-1)?.edit.layers,shot.edit.layers);
 expect(saved.library.photos[0]!.cameraLook).toMatchObject({film:'Neón 800',push:1,halation:22});
 assert.deepEqual(saved.library.recipes[0]!.edit.layers,edit.layers);
});

test('camera preferences keep a film and forget its settings with another one',()=>{
 expect(optics({film:'Neón 800',push:9,halation:140})).toEqual({film:'Neón 800',push:2,halation:100});
 expect(optics({film:'Sol 100',push:2,halation:40})).toEqual({film:'Sol 100'});
 expect(optics({film:'Velvia',push:2})).toEqual({});
 const saved=decodeCameraPreferences({profile:'field',film:'Vela 3200',push:-2});
 expect(saved).toMatchObject({film:'Vela 3200',push:-2});
 const next=decodeCameraPreferences(JSON.parse(JSON.stringify({...saved,...loadFilm('Piel 400')})));
 assert.deepEqual([next.film,next.push,next.halation],['Piel 400',undefined,undefined]);
 assert.equal(filmName({film:'Vela 3200',push:-2},translators.en),'Candle 3200 −2');
 assert.equal(filmName({},translators.es),'Original');
});

test('a camera with a film develops light, glow, film and grain in that order, and keeps the classic recipes',()=>{
 const base={seed:7,exposure:0,temperature:0} as const;
 for(const {id:profile} of cameras){
  const layers=cameraEdit({profile,film:'Neón 800',push:1,...base,fish:true,light:{kind:'prism',amount:30,variant:0}}).layers!;
  const types=layers.map(layer=>layer.type),at=(type:string)=>types.findIndex(item=>item===type);
  assert.ok(at('light-prism')===0&&at('film-halation')<at('film-stock')&&at('film-stock')<at('organic-grain')&&types.at(-1)==='fisheye',types.join());
  assert.equal(layers[at('film-stock')]!.amount,1);
  assert.equal(types.filter(type=>type.endsWith('grain')).length,1);
  assert.ok(!cameraEdit({profile,film:'Neón 800',halation:0,...base}).layers!.some(layer=>layer.type==='film-halation'));
  assert.ok(!cameraEdit({profile,film:'Piel 400',...base}).layers!.some(layer=>layer.type==='film-halation'));
 }
 assert.deepEqual(filmLayers({film:'Cine 800',push:2,halation:50}),[['temperature',-18],['tint',12],['fade',9],['grain',38]]);
 assert.deepEqual(stocks.slice(0,6),['Original','Sol 100','Cine 800','Plata 320','Digi 2003','Digi 2007']);
});

test('the darkroom develops with its own push and glow, and an album shares only those',()=>{
 const shot=makeNegative(photo(),{profile:'field',seed:7,exposure:0,temperature:0,film:'Neón 800',push:2,halation:10});
 const look=startingLook(shot);
 assert.deepEqual(redevelop(shot.edit,look,'field','Neón 800',100).layers,shot.edit.layers);
 const fresh=redevelop(shot.edit,look,'field','Neón 800',100,{}).layers!;
 assert.equal(fresh.find(layer=>layer.type==='film-stock')?.amount,0);
 assert.equal(fresh.find(layer=>layer.type==='film-halation')?.amount,stockHalation('Neón 800'));
 const other=photo('b'),development={push:1,halation:80};
 const album=redevelopAlbum([shot,other],'field','Ocaso 400',50,development);
 for(const item of [shot,other])assert.deepEqual(album.get(item),redevelop(item.edit,startingLook(item),'field','Ocaso 400',50,development));
});

test('films travel in presets, QR codes, pasted edits and copied layers',()=>{
 const edit={...freshEdit(),layers:filmForPhoto('Neón 800',id)};
 const recipe:Recipe={id:'r',name:'Noche',description:'',edit};
 const looks=(value:EffectLayer[]|undefined)=>value?.map(layer=>({...layer,id:''}));
 assert.deepEqual(looks(decodeRecipe(portableRecipe(recipe)).edit.layers),looks(edit.layers));
 assert.deepEqual(looks(decodePresetQr(encodePresetQr(recipe,'Ana')).edit.layers),looks(edit.layers));
 assert.deepEqual(pastedEdit(freshEdit(),edit).layers,edit.layers);
 const half=scaleRecipe(edit,50).layers!.find(layer=>layer.type==='film-stock')!;
 assert.deepEqual([half.film,half.amount,half.intensity],['Neón 800',0,50]);
 assert.deepEqual(decodeEdit(JSON.parse(JSON.stringify(edit)))?.layers,edit.layers);
 // A preset with a film from a newer version is refused instead of importing as something else.
 assert.throws(()=>decodeRecipe(portableRecipe(recipe).replace('Neón 800','Futuro 1')));
});

test('changing the film of a photo moves its glow and grain, unless the user set them',()=>{
 const summary=(layers:EffectLayer[])=>layers.map(layer=>[layer.type,layer.amount]);
 const film=(layers:EffectLayer[])=>layers.find(layer=>layer.film)!.id;
 const start=filmForPhoto('Piel 400',id);
 assert.deepEqual(summary(start),[['film-stock',0],['organic-grain',stockGrain('Piel 400')]]);
 const neon=changeFilm(start,film(start),{film:'Neón 800'},id);
 assert.deepEqual(summary(neon),summary(filmForPhoto('Neón 800',id)));
 const pushed=changeFilm(neon,film(neon),{push:2},id);
 assert.deepEqual(summary(pushed),[['film-halation',60],['film-stock',2],['organic-grain',stockGrain('Neón 800',2)]]);
 const back=changeFilm(pushed,film(pushed),{film:'Carnaval 100'},id);
 assert.deepEqual(summary(back),[['film-stock',1],['organic-grain',stockGrain('Carnaval 100',1)]]);
 const own=neon.map(layer=>layer.film?layer:{...layer,amount:91});
 assert.deepEqual(summary(changeFilm(own,film(own),{film:'Ceniza 100'},id)),[['film-halation',91],['film-stock',0],['organic-grain',91]]);
 assert.ok(filmStocks.every(({id:name})=>stockOf(name).id===name));
});

test('no brand of film reaches the app, its translations or the store',()=>{
 const brands=/\b(kodak|kodachrome|portra|ektar|ektachrome|fuji\w*|velvia|superia|provia|acros|ilford|delta 3200|cinestill|tri-?x)\b/i;
 const files=['src','store'].flatMap(folder=>readdirSync(folder,{recursive:true,encoding:'utf8'}).filter(file=>/\.(tsx?|md|txt|json)$/.test(file)).map(file=>folder+'/'+file));
 assert.ok(files.length>100);
 // Camera brands appear where RAW files and their dates are read.
 const readers=['src/import/incoming.ts','src/library/capture-date.ts'];
 assert.deepEqual(files.filter(file=>!readers.includes(file)&&brands.test(readFileSync(file,'utf8'))),[]);
 // Test fixtures need the original ids to compare the numbers.
 assert.deepEqual(Object.keys(filmSources),[...filmIds]);
 for(const name of filmIds)assert.notEqual(translators.en(name),name);
});

test('the license credit is in the app and next to the data',()=>{
 const credit='Film simulations from GlassMeter by Glass Works (glass-works.ai)',license='https://creativecommons.org/licenses/by/4.0/';
 for(const file of ['src/film/film-credits.tsx','src/film/NOTICE.md']){
  const text=readFileSync(file,'utf8');
  assert.ok(text.includes(credit)&&text.includes(license),file);
 }
 assert.ok(readFileSync('src/settings/settings-screen.tsx','utf8').includes('<FilmCredits/>'));
});
