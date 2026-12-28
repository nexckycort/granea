import assert from 'node:assert/strict';

export async function checkSessionControls(camera){
 camera().slot.onLayout({nativeEvent:{layout:{width:360,height:450}}});
 const exposureRequests=[],zoomRequests=[];
 camera().skia.ref.current={controller:{minZoom:1,maxZoom:5,setZoom:async value=>{zoomRequests.push(value);throw new Error('Zoom cancelled');},setExposureBias:async value=>{
  exposureRequests.push(value);
  if(value===2)throw new Error('Exposure request cancelled');
 }}};
 camera().skia.onStarted();
 camera().control.onChange(2);
 assert.equal(camera().skia.exposure,undefined);
 await Promise.resolve();
 assert.ok(camera().skia);
 camera().control.onChange(0);
 camera();
 assert.deepEqual(exposureRequests,[2,0]);
 camera().touch.zoom.change(2);
 assert.equal(camera().skia.zoom,undefined);
 await Promise.resolve();
 camera().chips.onChange('1×');
 camera();
 await Promise.resolve();
 camera().touch.zoom.change(3);
 camera();
 await Promise.resolve();
 assert.ok(camera().skia);
 assert.deepEqual(zoomRequests,[2,1,3]);
}
