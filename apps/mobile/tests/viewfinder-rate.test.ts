import {expect,test} from 'bun:test';
import type {CameraPhotoOutput} from 'react-native-vision-camera';
import {newPace,noteFrame,viewfinderConstraints,viewfinderRate} from '../src/camera/viewfinder-rate';
import {decodeCameraPreferences} from '../src/camera/analog-camera';

const output={} as CameraPhotoOutput;
const camera=(smooth:boolean,reprocesses:boolean)=>({supportsFPS:(fps:number)=>smooth||fps<=30,supportsSpeedQualityPrioritization:reprocesses});

test('only capable cameras ask for 60, and the rest keep exactly what they had',()=>{
 expect([undefined,camera(false,false),camera(true,false),camera(false,true)].map(viewfinderRate)).toEqual([30,30,30,30]);
 expect(viewfinderRate(camera(true,true))).toBe(60);
 expect(viewfinderConstraints(30,output)).toEqual([{fps:30}]);
 expect(viewfinderConstraints(60,output)).toEqual([{resolutionBias:output},{fps:60}]);
});

const run=(times:number[])=>{const pace=newPace('a');return times.filter(took=>noteFrame(pace,took)).length;};
test('the viewfinder steps back once when most frames are late for a while',()=>{
 expect(run(Array(600).fill(9))).toBe(0);
 // Compiling a filter now and then, or one slow second, is not a slow phone.
 expect(run(Array.from({length:600},(_,index)=>index%45===0?400:9))).toBe(0);
 expect(run([...Array(45).fill(30),...Array(45).fill(9),...Array(45).fill(30),...Array(45).fill(9)])).toBe(0);
 expect(run(Array(600).fill(22))).toBe(1);
});

test('the quick shutter is off until it is chosen',()=>{
 for(const value of [undefined,{},{fast:'true'},{fast:1}])expect(decodeCameraPreferences(value).fast??false).toBe(false);
 expect(decodeCameraPreferences(JSON.parse(JSON.stringify(decodeCameraPreferences({fast:true})))).fast).toBe(true);
});
