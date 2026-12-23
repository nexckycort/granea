import {Skia,type SkCanvas,type SkSurface} from '@shopify/react-native-skia';

/**
 * One GPU surface serves exports and preview stages. A canvas from `getCanvas()` keeps its surface alive until
 * the JS garbage collector runs, so a surface per tile or per slider step fills memory before it is released.
 * Callers draw and read back in the same synchronous block, which keeps them from seeing each other's pixels.
 */
let workspace:{surface:SkSurface;canvas:SkCanvas;width:number;height:number}|undefined;

export function offscreen(width:number,height:number){
 if(workspace&&workspace.width>=width&&workspace.height>=height)return workspace;
 const size={width:Math.max(width,workspace?.width??0),height:Math.max(height,workspace?.height??0)};
 const surface=Skia.Surface.MakeOffscreen(size.width,size.height)??Skia.Surface.Make(size.width,size.height);
 if(!surface)return;
 workspace?.surface.dispose();
 workspace={surface,canvas:surface.getCanvas(),...size};
 return workspace;
}
