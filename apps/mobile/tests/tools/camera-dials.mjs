import assert from 'node:assert/strict';

export async function checkDials(dialView,device){
 dialView().slot.onLayout({nativeEvent:{layout:{width:360,height:450}}});
 const requests=[],zooms=[];
 dialView().skia.ref.current={controller:{minZoom:1,maxZoom:5,setZoom:async value=>{zooms.push(value);throw new Error("Zoom cancelled");},setExposureBias:async value=>{
  requests.push(value);
  if(value===2)throw new Error('Exposure request cancelled');
 }}};
 dialView().skia.onStarted();
 const dragDial=(label,delta)=>{
  const dial=dialView().labels[label];
  assert.equal(dial.onResponderGrant({nativeEvent:{pageY:200}}),true);
  dial.onResponderMove({nativeEvent:{pageY:200-delta}});
  dial.onResponderRelease();
 };
 dragDial('Exposición de cámara',180);
 assert.equal(dialView().skia.exposure,undefined);
 await Promise.resolve();
 assert.ok(dialView().skia);
 assert.deepEqual(requests,[2]);
 dragDial('Exposición de cámara',0);
 dialView();
 assert.deepEqual(requests,[2,0]);
 dragDial('Ampliación',60);
 assert.equal(dialView().skia.zoom,undefined);
 await Promise.resolve();
 assert.ok(dialView().skia);
 assert.deepEqual(zooms,[2]);
 dragDial('Ampliación',0);
 dialView().chips.onChange('1×');
 dialView();
 await Promise.resolve();
 assert.deepEqual(zooms,[2,1]);
 dialView().touch.zoom.change(3);
 dialView();
 await Promise.resolve();
 assert.ok(dialView().skia);
 assert.deepEqual(zooms,[2,1,3]);
 device.supportsExposureBias=false;
 assert.equal(dialView().labels['Exposición de cámara'],undefined);
}
