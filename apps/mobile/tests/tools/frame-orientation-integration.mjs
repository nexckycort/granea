// Draw frames through the installed SkiaCamera renderer and follow the corners of the buffer.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const [os]=process.argv.slice(2);
mock.module('react-native',()=>({Platform:{OS:os}}));
let matrix;
const multiply=([a,b,c,d,e,f])=>{
 const [A,B,C,D,E,F]=matrix;
 matrix=[A*a+C*b,B*a+D*b,A*c+C*d,B*c+D*d,A*e+C*f+E,B*e+D*f+F];
};
const canvas={
 save(){matrix=[1,0,0,1,0,0];},restore(){},
 translate:(x,y)=>multiply([1,0,0,1,x,y]),scale:(x,y)=>multiply([x,0,0,y,0,0]),
 rotate(degrees){const r=degrees*Math.PI/180;multiply([Math.cos(r),Math.sin(r),-Math.sin(r),Math.cos(r),0,0]);},
};
mock.module('@shopify/react-native-skia',()=>({Skia:{Image:{MakeImageFromNativeBuffer:()=>({dispose(){}})}}}));
const root='../../node_modules/react-native-vision-camera-skia/src/';
mock.module(root+'SurfacesCache.ts',()=>({getSurface:()=>({getCanvas:()=>canvas,makeImageSnapshot:()=>({})})}));
const {renderToTexture}=await import(root+'render.ts');
/** Where the top left corner of a 640 x 480 buffer lands on the 480 x 640 preview. */
function corner(orientation,isMirrored){
 let at;
 renderToTexture({orientation,isMirrored,width:640,height:480,getNativeBuffer:()=>({pointer:0,release(){}})},()=>{at=matrix.slice(4).map(Math.round);});
 return at;
}
// Rear camera: the top of the scene is on the left of the buffer, so its corner goes to the top right.
assert.deepEqual(corner('left',false),[480,0]);
// Front camera. An iPhone lays the buffer out like the rear one but reports `right`. Mirrored, it goes to the top left.
// Android reports `right` for a buffer that has the top of the scene on its right, so its corner goes to the bottom right.
assert.deepEqual(corner('right',true),os==='ios'?[0,0]:[480,640]);
