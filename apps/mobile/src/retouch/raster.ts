import {AlphaType,BlendMode,BlurStyle,ColorType,FilterMode,ImageFormat,MipmapMode,PaintStyle,Skia,StrokeCap,StrokeJoin,TileMode,type SkCanvas,type SkImage,type SkRuntimeEffect,type SkShader,type SkSurface} from '@shopify/react-native-skia';
import {clip,grow,operationBounds,scaled,type Box,type Grid,type HairMask,type Operation,type Stroke} from './model';
import {cloneSource,hairSource,hairUniforms,patchSource,teethSource,toneSource} from './shaders';

type Own=<T extends {dispose():void}>(resource:T)=>T;
export function withResources<T>(run:(own:Own)=>T){
 const resources:{dispose():void}[]=[];
 try{return run(resource=>{resources.push(resource);return resource;});}
 finally{for(const resource of resources.reverse())resource.dispose();}
}
const rect=(box:Box)=>Skia.XYWHRect(box.x,box.y,box.width,box.height);

// Surfaces stay alive until the garbage collector finds their canvas, so the small ones are reused.
type Workspace={surface:SkSurface;canvas:SkCanvas};
function workspace(surface:SkSurface|null):Workspace{
 if(!surface)throw new Error('No hay memoria suficiente para retocar esta foto.');
 return {surface,canvas:surface.getCanvas()};
}
const scratchEdge=1024;
let scratch:Workspace|undefined;
/** Draws on a transparent area of the shared surface and returns a copy of it. */
function sketch(width:number,height:number,draw:(canvas:SkCanvas)=>void){
 scratch??=workspace(Skia.Surface.Make(scratchEdge,scratchEdge));
 const {canvas,surface}=scratch;
 canvas.save();
 canvas.clear(Skia.Color('transparent'));
 draw(canvas);
 canvas.restore();
 return surface.makeImageSnapshot(Skia.XYWHRect(0,0,width,height));
}

const effects=new Map<string,SkRuntimeEffect>();
function effect(source:string){
 const cached=effects.get(source);
 if(cached)return cached;
 const made=Skia.RuntimeEffect.Make(source);
 if(!made)throw new Error('No se pudo iniciar el retoque en este dispositivo.');
 effects.set(source,made);
 return made;
}

/** `cover` reaches full strength across the whole brush, for marks that must hide what is below. */
function drawMask(canvas:SkCanvas,strokes:Stroke[],side:number,width:number,height:number,cover:boolean){
 withResources(own=>{
  for(const {points,radius,erase} of strokes){
   const r=radius*side;
   const builder=own(Skia.PathBuilder.Make());
   builder.moveTo(points[0]!*width,points[1]!*height);
   // A tap is a segment too short to see, drawn as a dot by its round ends.
   if(points.length<4)builder.lineTo(points[0]!*width+.01,points[1]!*height);
   for(let i=2;i<points.length;i+=2)builder.lineTo(points[i]!*width,points[i+1]!*height);
   const paint=own(Skia.Paint());
   paint.setAntiAlias(true);
   paint.setColor(Skia.Color('white'));
   if(erase)paint.setBlendMode(BlendMode.DstOut);
   paint.setStyle(PaintStyle.Stroke);
   paint.setStrokeCap(StrokeCap.Round);
   paint.setStrokeJoin(StrokeJoin.Round);
   paint.setStrokeWidth(r*(cover?2.3:1.5));
   paint.setMaskFilter(own(Skia.MaskFilter.MakeBlur(BlurStyle.Normal,r*(cover?.07:.2),true)));
   canvas.drawPath(own(builder.build()),paint);
  }
 });
}

function drawSelection(canvas:SkCanvas,{box,cols,rows,alpha}:HairMask,width:number,height:number){
 const data=new Uint8Array(cols*rows*4);
 for(let i=0;i<alpha.length;i++)data.fill(alpha[i]!,i*4,i*4+4);
 withResources(own=>{
  const image=own(makeImage(own,data,cols,rows,AlphaType.Premul));
  canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,cols,rows),rect(scaled(box,width,height)),FilterMode.Linear,MipmapMode.None,own(Skia.Paint()));
 });
}

/** Mask of `area`, in pixels of an image of the given size, drawn at the requested texture size. */
function maskImage(strokes:Stroke[],area:Box,width:number,height:number,cols:number,rows:number,cover:boolean,selection?:HairMask){
 return sketch(cols,rows,canvas=>{
  canvas.scale(cols/area.width,rows/area.height);
  canvas.translate(-area.x,-area.y);
  if(selection)drawSelection(canvas,selection,width,height);
  drawMask(canvas,strokes,Math.min(width,height),width,height,cover);
 });
}
/** RGBA bytes of the whole image. */
export function pixelsOf(image:SkImage){
 const width=image.width(),height=image.height();
 const pixels=image.readPixels(0,0,{width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
 if(!(pixels instanceof Uint8Array))throw new Error('No hay memoria suficiente para retocar esta foto.');
 return pixels;
}
export function readMask(strokes:Stroke[],area:Box,width:number,height:number,cols:number,rows:number,cover:boolean){
 return withResources(own=>{
  const pixels=pixelsOf(own(maskImage(strokes,area,width,height,cols,rows,cover)));
  return Uint8Array.from({length:cols*rows},(_,i)=>pixels[i*4+3]!);
 });
}
/** Reads an area of the image, averaged down to the requested number of cells. */
export const readArea=(image:SkImage,area:Box,cols:number,rows:number)=>
 withResources(own=>pixelsOf(own(shrinkArea(image,area,cols,rows))));
export function shrinkArea(image:SkImage,area:Box,cols:number,rows:number){
 return withResources(own=>{
  const paint=own(Skia.Paint());
  return sketch(cols,rows,canvas=>{
   canvas.drawImageRectOptions(image,rect(area),Skia.XYWHRect(0,0,cols,rows),FilterMode.Linear,cols<area.width*.75?MipmapMode.Linear:MipmapMode.None,paint);
  });
 });
}

export function makeImage(own:Own,data:Uint8Array,width:number,height:number,alphaType:AlphaType){
 const image=Skia.Image.MakeImage({width,height,colorType:ColorType.RGBA_8888,alphaType},own(Skia.Data.fromBytes(data)),width*4);
 if(!image)throw new Error('No hay memoria suficiente para retocar esta foto.');
 return image;
}
const gridShader=(own:Own,data:Uint8Array,grid:Grid,filter:FilterMode)=>
 own(own(makeImage(own,data,grid.cols,grid.rows,AlphaType.Opaque)).makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None));

const tileEdge=1024;
let tiles:Workspace|undefined;
/**
 * Draws one tile on the GPU and returns it as a plain CPU image. Shaders run fast there, and the
 * surface converts color profiles: CPU surfaces have none, so a Display P3 photo drawn into one
 * directly would come out with dull colors.
 */
function renderTile(width:number,height:number,draw:(canvas:SkCanvas)=>void){
 tiles??=workspace(Skia.Surface.MakeOffscreen(tileEdge,tileEdge)??Skia.Surface.Make(tileEdge,tileEdge));
 const {surface,canvas}=tiles;
 canvas.save();
 canvas.clear(Skia.Color('transparent'));
 draw(canvas);
 canvas.restore();
 surface.flush();
 return withResources(own=>{
  const tile=own(surface.makeImageSnapshot(Skia.XYWHRect(0,0,width,height)));
  return makeImage(own,pixelsOf(tile),width,height,AlphaType.Premul);
 });
}
/** Runs a shader over a small grid, where one cell is one pixel. */
export function runShader(source:string,uniforms:number[],inputs:SkImage[],width:number,height:number,filter=FilterMode.Nearest){
 return withResources(own=>{
  const paint=own(Skia.Paint());
  const children=inputs.map(image=>own(image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None)));
  paint.setShader(own(effect(source).makeShaderWithChildren(uniforms,children)));
  paint.setBlendMode(BlendMode.Src);
  return renderTile(width,height,canvas=>canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint));
 });
}
function* tilesOf(area:Box){
 for(let y=area.y;y<area.y+area.height;y+=tileEdge)for(let x=area.x;x<area.x+area.width;x+=tileEdge)
  yield {x,y,width:Math.min(tileEdge,area.x+area.width-x),height:Math.min(tileEdge,area.y+area.height-y)};
}

/** Replays one operation on a surface of any size. Only the pixels around its strokes are touched. */
export function applyOperation({surface,canvas}:Workspace,width:number,height:number,operation:Operation){
 const area=operationBounds(operation,width,height);
 if(!area.width||!area.height)return;
 withResources(own=>{
  const placed=(image:SkImage,x:number,y:number,scaleX=1,scaleY=1,filter=FilterMode.Nearest)=>{
   const matrix=own(Skia.Matrix());
   matrix.translate(x,y);matrix.scale(scaleX,scaleY);
   return own(own(image).makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None,matrix));
  };
  const ratio=Math.min(1,scratchEdge/Math.max(area.width,area.height));
  const cols=Math.max(1,Math.round(area.width*ratio)),rows=Math.max(1,Math.round(area.height*ratio));
  const mask=placed(maskImage(operation.strokes,area,width,height,cols,rows,operation.kind==='patch',operation.kind==='hair'?operation.selection:undefined),
   area.x,area.y,area.width/cols,area.height/rows,FilterMode.Linear);
  const program=prepare(operation,width,height,own);
  const replace=own(Skia.Paint());
  replace.setBlendMode(BlendMode.Src);

  // Tiles must read the pixels from before this operation. Those that read nearby pixels wait until
  // the next row has been read, and copies from elsewhere wait for the whole area.
  const waiting:{image:SkImage;x:number;y:number}[]=[];
  const write=(keep:number)=>{
   while(waiting.length>keep){
    const {image,x,y}=waiting.shift()!;
    canvas.drawImage(image,x,y,replace);
    image.dispose();
   }
  };
  const delay=program.distant?Infinity:Math.ceil(area.width/tileEdge)+1;
  for(const tile of tilesOf(area)){
   const image=withResources(ownTile=>{
    const reads=clip(grow(tile,program.margin),width,height);
    const near=ownTile(copyImage(surface,reads)),matrix=ownTile(Skia.Matrix());
    matrix.translate(reads.x,reads.y);
    const below=ownTile(near.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None,matrix));
    let source=below;
    if(program.shift){
     const from=clip({...tile,x:tile.x+program.shift[0],y:tile.y+program.shift[1]},width,height);
     if(from.width&&from.height){
      const far=ownTile(copyImage(surface,from)),move=ownTile(Skia.Matrix());
      move.translate(from.x,from.y);
      source=ownTile(far.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None,move));
     }
    }
    const paint=ownTile(Skia.Paint());
    paint.setShader(ownTile(effect(program.source).makeShaderWithChildren(program.uniforms,
     [below,...(program.copies?[source]:[]),...program.textures,mask])));
    paint.setBlendMode(BlendMode.Src);
    return renderTile(tile.width,tile.height,target=>{
     target.translate(-tile.x,-tile.y);
     target.drawRect(rect(tile),paint);
    });
   });
   waiting.push({image,x:tile.x,y:tile.y});
   write(delay);
  }
  write(0);
 });
}
const copyImage=(surface:SkSurface,box:Box)=>surface.makeImageSnapshot(rect(box));

type Program={
 source:string;uniforms:number[];textures:SkShader[];
 /** Pixels read around each tile. */
 margin:number;
 copies?:boolean;distant?:boolean;shift?:[number,number];
};
function prepare(operation:Operation,width:number,height:number,own:Own):Program{
 const place=(grid:Grid)=>{
  const box=scaled(grid.box,width,height);
  return [box.x,box.y,box.width/grid.cols,box.height/grid.rows];
 };
 switch(operation.kind){
  case 'patch':{
   const {grid,range,offsets,tone}=operation,at=place(grid);
   return {
    source:patchSource,uniforms:[...at,grid.cols,grid.rows,range],copies:true,distant:true,
    textures:[gridShader(own,offsets,grid,FilterMode.Nearest),gridShader(own,tone,grid,FilterMode.Linear)],
    margin:Math.ceil((farthest(offsets)+2)*Math.max(at[2]!,at[3]!)),
   };
  }
  case 'tone':return {
   source:toneSource,uniforms:[...place(operation.grid),operation.range,operation.amount],
   textures:[gridShader(own,operation.tone,operation.grid,FilterMode.Linear)],margin:0,
  };
  case 'clone':{
   const shift:[number,number]=[Math.round(operation.dx*width),Math.round(operation.dy*height)];
   return {source:cloneSource,uniforms:[0,0,width,height,...shift,operation.amount],textures:[],margin:0,copies:true,distant:true,shift};
  }
  case 'teeth':case 'hair':{
   const near=Math.max(1,Math.min(width,height)*.0035),uniforms=[...operation.reference,operation.amount,near];
   const margin=Math.ceil(near)+1;
   if(operation.kind==='teeth')return {source:teethSource,uniforms,textures:[],margin};
   const {dye,curve,tolerance}=hairUniforms(operation.color,operation.reference,operation.reach,operation.selection!==undefined);
   return {source:hairSource,uniforms:[...uniforms,...dye,curve,tolerance],textures:[],margin};
  }
 }
}
function farthest(offsets:Uint8Array){
 let reach=0;
 for(let i=0;i<offsets.length;i+=4)
  reach=Math.max(reach,Math.abs(offsets[i]!*4-510),Math.abs(offsets[i+1]!*4-510));
 return reach+2;
}

function drawPhoto(target:Workspace,image:SkImage,width:number,height:number){
 const scaleX=image.width()/width,scaleY=image.height()/height;
 withResources(own=>{
  const paint=own(Skia.Paint());
  paint.setBlendMode(BlendMode.Src);
  for(const {x,y,width:w,height:h} of tilesOf({x:0,y:0,width,height})){
   const tile=renderTile(w,h,canvas=>canvas.drawImageRectOptions(image,
    Skia.XYWHRect(x*scaleX,y*scaleY,w*scaleX,h*scaleY),Skia.XYWHRect(0,0,w,h),FilterMode.Linear,scaleX>1.5?MipmapMode.Linear:MipmapMode.None,paint));
   try{target.canvas.drawImage(tile,x,y,paint);}finally{tile.dispose();}
  }
 });
}

export const maximumPixels=36_000_000;
export function outputSize(width:number,height:number){
 const ratio=Math.min(1,Math.sqrt(maximumPixels/(width*height)));
 return {width:Math.floor(width*ratio),height:Math.floor(height*ratio)};
}
const pause=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});

/**
 * Applies every operation to the original photo and encodes the result as a new image. Disposes the
 * decoded photo as soon as it is copied, because both take up to 144 MB.
 */
export async function renderCopy(image:SkImage,operations:Operation[],format:ImageFormat,cancelled:()=>boolean){
 const {width,height}=outputSize(image.width(),image.height());
 const target=workspace(Skia.Surface.Make(width,height));
 try{
  try{drawPhoto(target,image,width,height);}finally{image.dispose();}
  for(const operation of operations){
   await pause();
   if(cancelled())return;
   applyOperation(target,width,height,operation);
  }
  await pause();
  if(cancelled())return;
  const snapshot=target.surface.makeImageSnapshot();
  try{return snapshot.encodeToBytes(format,97);}finally{snapshot.dispose();}
 }finally{target.surface.dispose();}
}

/** Keeps the last few results, so adding, undoing and adjusting a mark only replays what changed. */
export function createRenderer(photo:SkImage){
 const {width,height}={width:photo.width(),height:photo.height()};
 const target=workspace(Skia.Surface.Make(width,height));
 drawPhoto(target,photo,width,height);
 const base=target.surface.makeImageSnapshot();
 let cache:{operations:Operation[];image:SkImage}[]=[];
 function render(operations:Operation[]):SkImage{
  if(!operations.length)return base;
  const matching=cache.filter(entry=>entry.operations.length<=operations.length&&entry.operations.every((item,i)=>item===operations[i]));
  const start=matching.sort((a,b)=>b.operations.length-a.operations.length)[0];
  if(start?.operations.length===operations.length){
   cache=[...cache.filter(entry=>entry!==start),start];
   return start.image;
  }
  withResources(own=>{
   const paint=own(Skia.Paint());
   paint.setBlendMode(BlendMode.Src);
   target.canvas.drawImage(start?.image??base,0,0,paint);
  });
  for(const operation of operations.slice(start?.operations.length??0))applyOperation(target,width,height,operation);
  const image=target.surface.makeImageSnapshot();
  // Evicted images are left to the garbage collector, because a canvas may still draw them once.
  cache=[...cache,{operations,image}].slice(-5);
  return image;
 }
 return {width,height,base,render};
}
export type Renderer=ReturnType<typeof createRenderer>;
