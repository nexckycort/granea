import {InstrumentSerif_400Regular_Italic} from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import {Inter_600SemiBold} from '@expo-google-fonts/inter/600SemiBold';
import {ClipOp,FilterMode,ImageFormat,MipmapMode,Skia,TextAlign,type SkCanvas,type SkImage} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {freshEdit,photoRecipeEdit,uid,type Photo,type Recipe} from '../editor/model';
import {assetFile} from '../lib/asset-file';
import {renderFile} from '../render/engine';
import {C} from '../theme/theme';
import {qrModules,qrPath} from './qr-image';

export const cardSize={width:1080,height:1920};
const margin=60,gap=12,photoTop=60,photoHeight=590,codeTop=850;
const photoWidth=(cardSize.width-margin*2-gap)/2;
const codeEdge=cardSize.width-margin*2;

export type Comparison={before:string;after:string};
export type CardText={name:string;author:string;before:string;after:string};
type Own=<T extends {dispose():void}>(resource:T)=>T;

/** Renders the preset over a photo. The "before" side is the photo file itself. */
export async function renderComparison(uri:string,recipe:Recipe,signal:AbortSignal):Promise<Comparison>{
 const edit=freshEdit();
 const photo:Photo={id:'qr-card',uri,preview:uri,name:'',width:cardSize.width,height:cardSize.height,created:0,favorite:false,edit,history:[]};
 const after=await renderFile(photo,photoRecipeEdit(edit,recipe),{format:'JPEG',quality:95,size:'Original',info:false,haptics:false},signal,cardSize.width);
 return {before:uri,after};
}

function drawCover(canvas:SkCanvas,image:SkImage,x:number,own:Own){
 const target=Skia.XYWHRect(x,photoTop,photoWidth,photoHeight);
 const scale=Math.max(photoWidth/image.width(),photoHeight/image.height());
 const width=photoWidth/scale,height=photoHeight/scale;
 const source=Skia.XYWHRect((image.width()-width)/2,(image.height()-height)/2,width,height);
 canvas.save();
 canvas.clipRRect(Skia.RRectXY(target,22,22),ClipOp.Intersect,true);
 canvas.drawImageRectOptions(image,source,target,FilterMode.Linear,MipmapMode.None,own(Skia.Paint()));
 canvas.restore();
}

function drawCode(canvas:SkCanvas,text:string,own:Own){
 const modules=qrModules(text);
 // Whole pixels per module keep every edge sharp after the card is compressed.
 const scale=Math.floor(codeEdge/modules.length);
 const edge=modules.length*scale;
 const paint=own(Skia.Paint());
 const path=Skia.Path.MakeFromSVGString(qrPath(modules));
 if(!path)throw new Error('No se pudo crear la tarjeta.');
 own(path);
 canvas.save();
 canvas.translate((cardSize.width-edge)/2,codeTop+(codeEdge-edge)/2);
 paint.setColor(Skia.Color('white'));
 canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(0,0,edge,edge),18,18),paint);
 canvas.scale(scale,scale);
 paint.setAntiAlias(false);
 paint.setColor(Skia.Color('black'));
 canvas.drawPath(path,paint);
 canvas.restore();
}

async function loadFont(module:number,own:Own){
 const data=own(Skia.Data.fromBytes(await new File((await assetFile(module)).uri).bytes()));
 const face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
 if(!face)throw new Error('No se pudo cargar la fuente del texto.');
 return own(face);
}

async function loadImage(uri:string,own:Own){
 const data=own(Skia.Data.fromBytes(await new File(uri).bytes()));
 const image=Skia.Image.MakeImageFromEncoded(data);
 if(!image)throw new Error('No se pudo crear la tarjeta.');
 return own(image);
}

/** Draws the shareable card into a cache file and returns its URI. */
export async function drawQrCard(code:string,comparison:Comparison,text:CardText){
 const resources:{dispose():void}[]=[];
 const own:Own=resource=>{resources.push(resource);return resource;};
 try{
  const before=await loadImage(comparison.before,own),after=await loadImage(comparison.after,own);
  const fonts=own(Skia.TypefaceFontProvider.Make());
  fonts.registerFont(await loadFont(InstrumentSerif_400Regular_Italic,own),'Serif');
  fonts.registerFont(await loadFont(Inter_600SemiBold,own),'Sans');
  const surface=Skia.Surface.Make(cardSize.width,cardSize.height);
  if(!surface)throw new Error('No se pudo crear la tarjeta.');
  own(surface);
  const canvas=surface.getCanvas();
  // Paragraphs fall back to system fonts, which names in other scripts and emoji need.
  const write=(value:string,x:number,y:number,width:number,font:'Serif'|'Sans',fontSize:number,color:string,textAlign=TextAlign.Center)=>{
   const builder=own(Skia.ParagraphBuilder.Make({textAlign,maxLines:1,ellipsis:'…'},fonts));
   const paragraph=own(builder.pushStyle({fontFamilies:[font],fontSize,color:Skia.Color(color)}).addText(value).build());
   paragraph.layout(width);
   paragraph.paint(canvas,x,y);
  };
  canvas.clear(Skia.Color(C.bg));
  const right=margin+photoWidth+gap;
  for(const [image,label,x] of [[before,text.before,margin],[after,text.after,right]] as const){
   drawCover(canvas,image,x,own);
   write(label,x,photoTop+photoHeight+14,photoWidth,'Sans',26,C.muted);
  }
  write(text.name,margin,700,codeEdge,'Serif',76,C.paper);
  if(text.author)write(text.author,margin,790,codeEdge,'Sans',30,C.amber);
  drawCode(canvas,code,own);
  write('granea.',margin,1822,codeEdge,'Serif',54,C.paper);
  surface.flush();
  const bytes=own(surface.makeImageSnapshot()).encodeToBytes(ImageFormat.JPEG,95);
  if(!bytes?.length)throw new Error('No se pudo crear la tarjeta.');
  const file=new File(Paths.cache,'granea-preset-'+uid()+'.jpg');
  file.create();
  await file.write(bytes);
  return file.uri;
 }finally{for(const resource of resources.reverse())resource.dispose();}
}
