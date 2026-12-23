// The React Native Skia API on top of CanvasKit, so tests can run the modules that draw photos.
import {createRequire} from 'node:module';
import path from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
globalThis.CanvasKit=CK;
const source='../../node_modules/@shopify/react-native-skia/src/skia/';
const {JsiSkApi}=await import(source+'web/JsiSkia.ts');
const types=await import(source+'types/index.ts');
export const Skia=JsiSkApi(CK);
// There is no GPU here, and the app falls back to a raster surface.
Skia.Surface.MakeOffscreen=()=>null;
Skia.Surface.purgeCaches=()=>{};
export const skiaModule={...types,Skia,Canvas:'Canvas',Fill:'Fill',Group:'Group',Picture:'Picture',Rect:'Rect',Shader:'Shader',ImageShader:'ImageShader'};
