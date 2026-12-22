// Drive the installed SkiaCamera with fake frame outputs. A texture disposed
// on the JS thread can leave its UI wrapper charged to Hermes for every frame.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react',()=>({
 default:{memo:fn=>fn,createElement:jsx},useRef:()=>({}),useMemo:fn=>fn(),
 useCallback:fn=>fn,useEffect(){},useImperativeHandle(){},
}));
mock.module('react-native',()=>({Platform:{select:values=>values.android}}));
mock.module('@shopify/react-native-skia',()=>({Canvas:'canvas',Image:'image'}));
let output;
mock.module('react-native-vision-camera',()=>({
 useFrameOutput:config=>{output=config;return config;},useCamera(){},useOrientation(){},
}));
let ui=false;
mock.module('react-native-worklets',()=>({
 createSynchronizable:()=>({setBlocking(){}}),
 scheduleOnRN:(fn,image)=>fn(image),
 scheduleOnUI(fn,image){ui=true;try{fn(image);}finally{ui=false;}},
}));
mock.module('react-native-reanimated',()=>({
 useDerivedValue(){},
 useSharedValue:value=>({get:()=>value,set:next=>{value=next;}}),
}));
let released=0;
let snapshots=0;
const root='../../node_modules/react-native-vision-camera-skia/src/';
mock.module(root+'SurfacesCache.ts',()=>({clearSurfacesCache(){}}));
mock.module(root+'transformPoint.ts',()=>({transformPoint(){}}));
mock.module(root+'render.ts',()=>({renderToTexture:()=>({
 dispose(){snapshots++;},
 makeNonTextureImage:()=>({dispose(){assert.ok(ui);released++;}}),
})}));
const {SkiaCamera}=await import(root+'views/SkiaCamera.tsx');
SkiaCamera({device:'back',onFrame:(_,render)=>render(()=>{})});
for(let i=1;i<=3000;i++){
 output.onFrame({});
 assert.equal(snapshots,i);
 assert.equal(released,i-1);
}
