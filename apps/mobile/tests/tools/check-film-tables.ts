import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {filmDeveloper,filmTable} from '../../src/film/film-table';
import {filmStocks} from '../../src/film/stocks';
import {filmSources} from '../fixtures/film-sources';

// Compares every film with the whole GlassMeter data set, which is too large for the repository:
// git clone https://github.com/TrondW/glassmeter-film-looks && bun tests/tools/check-film-tables.ts glassmeter-film-looks
const [folder]=process.argv.slice(2);
if(!folder)throw new Error('Usage: check-film-tables.ts path-to-glassmeter-film-looks');
type Vectors={inputs:number[];cases:{pushPullStops:number;outputs:Record<string,number[]>}[]};
const vectors=JSON.parse(readFileSync(join(folder,'profiles/test-vectors.json'),'utf8')) as Vectors;
const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
for(const {id,kind} of filmStocks){
 const source=filmSources[id];
 const worst=vectors.cases.map(({pushPullStops,outputs})=>{
  const {develop,grey,weights}=filmDeveloper(id,pushPullStops),expected=outputs[source]!;
  const rgb=Float32Array.from(vectors.inputs);
  if(kind!=='mono')develop(rgb);
  else for(let i=0;i<rgb.length;i+=3)rgb.fill(grey(linear(rgb[i]!)*weights[0]+linear(rgb[i+1]!)*weights[1]+linear(rgb[i+2]!)*weights[2]),i,i+3);
  const difference=rgb.reduce((top,value,i)=>Math.max(top,Math.abs(value-expected[i]!)),0);
  return difference.toFixed(5);
 });
 const start=performance.now(),table=filmTable(id,0,33),time=performance.now()-start;
 const cube=readFileSync(join(folder,'luts/cube-srgb-33',source+'.cube'),'utf8').split('\n').filter(line=>/^[\d.]+ [\d.]+ [\d.]+/.test(line));
 if(cube.length!==33**3)throw new Error('Unexpected cube size.');
 let sum=0,top=0,far=0;
 cube.forEach((line,i)=>line.trim().split(/\s+/).forEach((value,c)=>{
  const difference=Math.abs(Number(value)*255-table[i*4+c]!);
  sum+=difference;top=Math.max(top,difference);if(difference>2)far++;
 }));
 console.log(id.padEnd(14),'vectors at 0, +2, -1:',worst.join(' '),'| cube mean',(sum/cube.length/3).toFixed(3),'max',top.toFixed(2),'over 2 levels',far,'|',time.toFixed(1)+' ms');
}
