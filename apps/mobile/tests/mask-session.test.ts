import {expect,test} from 'bun:test';
import {createDetector,type Detection,type Found} from '../src/masks/detection';
import {foundArea,newArea,type FoundKind} from '../src/masks/mask-model';
import {maskSession,startSession,type MaskAction,type MaskSession} from '../src/masks/mask-session';

function detector(){
 const runs:{target:FoundKind;signal:AbortSignal;finish:(found:Found|null)=>void;fail:(error:Error)=>void}[]=[];
 const states:Detection[]=[],discarded:string[]=[],found:string[]=[];
 const subject=createDetector({
  run:(target,signal)=>new Promise((finish,fail)=>{runs.push({target,signal,finish,fail});}),
  discard:raster=>{discarded.push(raster);},found:(target,raster)=>{found.push(target+':'+raster);},change:state=>{states.push(state);},
 });
 return {...subject,runs,states,discarded,found};
}
const last=(states:Detection[])=>states.at(-1);

test('a detection reports what it found, a doubt, nothing or a failure',async()=>{
 const d=detector();
 const cases:[(run:typeof d.runs[number])=>void,Detection][]=[
  [run=>run.finish({raster:'a',doubtful:false}),{kind:'idle'}],
  [run=>run.finish({raster:'b',doubtful:true}),{kind:'doubtful',target:'Cielo'}],
  [run=>run.finish(null),{kind:'empty',target:'Cielo'}],
  [run=>run.fail(new Error('x')),{kind:'failed',target:'Cielo'}],
 ];
 for(const [end,state] of cases){
  const done=d.start('Cielo');
  expect(last(d.states)).toEqual({kind:'running',target:'Cielo'});
  end(d.runs.at(-1)!);
  await done;
  expect(last(d.states)).toEqual(state);
 }
 expect(d.found).toEqual(['Cielo:a','Cielo:b']);
 expect(d.discarded).toEqual([]);
});

test('cancelling after the last await drops the result and its file',async()=>{
 const d=detector();
 const done=d.start('Sujeto');
 d.runs[0].finish({raster:'late',doubtful:false});
 // The result is already on its way when the user cancels.
 d.cancel();
 await done;
 expect(d.runs[0].signal.aborted).toBe(true);
 expect(d.found).toEqual([]);
 expect(d.discarded).toEqual(['late']);
 expect(last(d.states)).toEqual({kind:'idle'});
});

test('a replaced detection cannot speak for the new one',async()=>{
 const d=detector();
 const first=d.start('Sujeto'),second=d.start('Cielo');
 expect(d.runs[0].signal.aborted).toBe(true);
 d.runs[0].fail(new Error('stale'));
 await first;
 expect(last(d.states)).toEqual({kind:'running',target:'Cielo'});
 d.runs[1].finish({raster:'sky',doubtful:false});
 await second;
 expect(d.found).toEqual(['Cielo:sky']);
});

test('a closed editor hears nothing more',async()=>{
 const d=detector();
 const done=d.start('Fondo');
 const heard=d.states.length;
 d.dispose();
 d.runs[0].finish({raster:'late',doubtful:true});
 await done;
 expect(d.states).toHaveLength(heard);
 expect(d.discarded).toEqual(['late']);
});

const run=(state:MaskSession,...actions:MaskAction[])=>actions.reduce(maskSession,state);
test('brush, menu and tint replace each other as the panel is used',()=>{
 const painted=run(startSession,{type:'adding',open:true},{type:'created',id:'p',area:newArea('Pintada')});
 expect(painted).toMatchObject({selected:'p',adding:false,brush:'add',overlay:true});
 const found=run(painted,{type:'created',id:'s',area:foundArea('Sujeto','x')});
 expect(found).toMatchObject({selected:'s',brush:'off',overlay:true});
 expect(run(found,{type:'created',id:'r',area:newArea('Radial')})).toMatchObject({selected:'r',brush:'off',overlay:false});
 expect(run(painted,{type:'select',id:'s'}).brush).toBe('off');
 expect(run(painted,{type:'select',id:'p'})).toBe(painted);
 expect(run(painted,{type:'adding',open:true}).brush).toBe('off');
 const toned=run(painted,{type:'tone'});
 expect(toned).toMatchObject({overlay:false,brush:'add'});
 expect(run(toned,{type:'tone'})).toBe(toned);
 expect(run(toned,{type:'brush',brush:'remove'}).overlay).toBe(true);
 expect(run(toned,{type:'brush',brush:'off'}).overlay).toBe(false);
 expect(run(painted,{type:'size',size:.2},{type:'close'})).toEqual({selected:'p',adding:false,brush:'off',overlay:false,size:.2});
});
