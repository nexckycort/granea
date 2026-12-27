import assert from 'node:assert/strict';

export function checkDials(dialView,device){
 dialView().slot.onLayout({nativeEvent:{layout:{width:360,height:450}}});
 dialView().skia.onStarted();
 const dragDial=(label,delta)=>{
  const dial=dialView().labels[label];
  assert.equal(dial.onResponderGrant({nativeEvent:{pageY:200}}),true);
  dial.onResponderMove({nativeEvent:{pageY:200-delta}});
  dial.onResponderRelease();
 };
 dragDial('Exposición de cámara',180);
 assert.equal(dialView().skia.exposure,2);
 dragDial('Exposición de cámara',0);
 assert.equal(dialView().skia.exposure,0);
 dragDial('Ampliación',60);
 assert.equal(dialView().skia.zoom,2);
 dragDial('Ampliación',0);
 dialView().chips.onChange('1×');
 assert.equal(dialView().skia.zoom,1);
 device.supportsExposureBias=false;
 assert.equal(dialView().labels['Exposición de cámara'],undefined);
}
