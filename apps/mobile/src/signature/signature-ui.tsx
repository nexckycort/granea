import {useEffect,useState,type ReactNode} from 'react';
import {StyleSheet,View} from 'react-native';
import {Canvas,useCanvasRef,AlphaType,ColorType} from '@shopify/react-native-skia';
import Svg,{Circle,G,Path} from 'react-native-svg';
import {Segments,Txt,Toggle} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {amber,art,ivory,opacity,signatureBox,signatureInk} from './signature';
import {wordmark} from './wordmark';

export function SignatureControl({value,onChange}:{value:boolean;onChange:(enabled:boolean)=>void}){
 const t=useTranslation();
 return <View style={styles.control}>
  <View style={styles.label}>
   <Txt>{t('Firma de Granea')}</Txt>
   <Txt size={12} color={C.muted}>{t('Marfil o carbón según el fondo al exportar.')}</Txt>
  </View>
  <Toggle value={value} onChange={onChange}/>
 </View>;
}

const choices=['Por foto','Todas','Ninguna'] as const;
export function BatchSignatureControl({value,onChange}:{value:boolean|undefined;onChange:(choice:boolean|undefined)=>void}){
 const t=useTranslation();
 return <View style={styles.batch}>
  <Txt>{t('Firma de Granea')}</Txt>
  <Segments items={choices} value={value===undefined?choices[0]:value?choices[1]:choices[2]}
   onChange={choice=>onChange(choice===choices[0]?undefined:choice===choices[1])}/>
  <Txt size={12} color={C.muted}>{t('Por foto conserva la elección de la cámara.')}</Txt>
 </View>;
}

export function SignatureGuide({width,height,ink=ivory}:{width:number;height:number;ink?:string}){
 const box=signatureBox(width,height);
 return <View pointerEvents="none" style={{position:'absolute',left:box.x,top:box.y,opacity}}>
  <Svg width={box.width} height={box.height} viewBox={`0 0 ${art.width} ${art.height}`}>
   <G x={art.x} y={art.y}>
    <Path d={wordmark} fill={ink}/>
    <Circle cx={art.dotX} cy={art.dotY} r={art.radius} fill={amber}/>
   </G>
  </Svg>
 </View>;
}

// Only the bounded export preview needs a readback. Never sample live camera frames on JS.
export function SignedPreview({width,height,children}:{width:number;height:number;children:ReactNode}){
 const ref=useCanvasRef();
 const [sample,setSample]=useState<{width:number;height:number;ink:ReturnType<typeof signatureInk>}>();
 const ink=sample?.width===width&&sample.height===height?sample.ink:ivory;
 useEffect(()=>{
  let active=true;
  const frame=requestAnimationFrame(()=>{
   ref.current?.makeImageSnapshotAsync().then(image=>{
    try{
     if(!active)return;
     const w=image.width(),h=image.height();
     const pixels=image.readPixels(0,0,{width:w,height:h,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul});
     if(pixels instanceof Uint8Array)setSample({width,height,ink:signatureInk(pixels,w,h)});
    }finally{image.dispose();}
   }).catch(()=>{});
  });
  return ()=>{active=false;cancelAnimationFrame(frame);};
 },[ref,width,height,children]);
 return <View style={{width,height}}>
  <Canvas ref={ref} style={StyleSheet.absoluteFill}>{children}</Canvas>
  <SignatureGuide width={width} height={height} ink={ink}/>
 </View>;
}
const styles=StyleSheet.create({
 batch:{gap:8},
 control:{flexDirection:'row',alignItems:'center',gap:12,minHeight:56},
 label:{flex:1,gap:4},
});
