import {createRequire} from 'node:module';
import path from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';

const directory=path.dirname(createRequire(import.meta.url).resolve('canvaskit-wasm'));
export const createCanvasKit=()=>CanvasKitInit({locateFile:file=>path.join(directory,file)});
