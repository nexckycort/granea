import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';
import {decodeFace} from '../../src/makeup/face';
import {validateMakeup} from '../../src/makeup/makeup';
import {makeupShaderSource,makeupUniforms} from '../../src/makeup/makeup-shader';

// Renders makeup over a photo on the desktop, to judge shapes and colours without a device:
// bun tests/tools/render-makeup.ts photo.jpg face.json makeup.json output.png [x y width height]
const [photoPath,facePath,makeupPath,outputPath,...crop]=process.argv.slice(2);
if(!photoPath||!facePath||!makeupPath||!outputPath)throw new Error('Usage: render-makeup.ts photo face.json makeup.json output.png [x y width height]');
const require=createRequire(import.meta.url);
const ck=await CanvasKitInit({locateFile:file=>join(dirname(require.resolve('canvaskit-wasm')),file)});
const image=ck.MakeImageFromEncoded(await readFile(photoPath));
const face=decodeFace(JSON.parse(await readFile(facePath,'utf8')) as unknown);
const makeup=validateMakeup(JSON.parse(await readFile(makeupPath,'utf8')) as unknown);
const effect=ck.RuntimeEffect.Make(makeupShaderSource,error=>{throw new Error(error);});
if(!image||!face||!effect)throw new Error('Could not read the photo, the face or the shader.');
const width=image.width(),height=image.height();
const [x=0,y=0,w=width,h=height]=crop.map(Number);
const values=makeupUniforms(makeup,face,width,height,width/height);
const photo=image.makeShaderOptions(ck.TileMode.Clamp,ck.TileMode.Clamp,ck.FilterMode.Linear,ck.MipmapMode.None);
const shader=values?effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,index)=>values[effect.getUniformName(index)]!).flat(),[photo]):photo;
const surface=ck.MakeSurface(w,h)!;
const paint=new ck.Paint();paint.setShader(shader);
const canvas=surface.getCanvas();
canvas.translate(-x,-y);
canvas.drawRect(ck.XYWHRect(x,y,w,h),paint);
const encoded=surface.makeImageSnapshot().encodeToBytes();
if(!encoded)throw new Error('Could not encode the output.');
await writeFile(outputPath,encoded);
