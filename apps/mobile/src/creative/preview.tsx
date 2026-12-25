import {depthOf} from '../lens/depth';
import {Canvas,Group,Text,useFont} from '@shopify/react-native-skia';
import {View} from 'react-native';
import {PhotoRender} from '../render/engine';
import type {Photo} from '../editor/model';
import {captionBox,layout,stickerBox,type Caption,type Project} from './layout';
import {faces} from './font';

function Picture({photo,width,height}:{photo:Photo;width:number;height:number}){
 return <PhotoRender uri={photo.preview} face={photo.face} depth={depthOf(photo)} width={width} height={height} sourceW={photo.width} sourceH={photo.height} edit={photo.edit}/>;
}

function Label({layer,width,height}:{layer:Caption;width:number;height:number}){
 const font=useFont(faces[layer.font],Math.min(width,height)*layer.size/100);
 if(!font)return null;
 const {x,y,scale,size,contrast}=captionBox(layer,width,height,font.measureText(layer.text).width);
 return <Canvas style={{position:'absolute',width,height}}>
  <Group origin={{x:width*layer.x/100,y:height*layer.y/100}} transform={[{rotate:layer.rotation*Math.PI/180}]}>
   <Group transform={[{translateX:x},{translateY:y},{scale}]}>
    {layer.effect==='Sombra'&&<Text text={layer.text} font={font} color={contrast} x={size*.055} y={size*.055}/>}
    {layer.effect==='Contorno'&&<Text text={layer.text} font={font} color={contrast} style="stroke" strokeWidth={size*.08} x={0} y={0}/>}
    <Text text={layer.text} font={font} color={layer.ink} x={0} y={0}/>
   </Group>
  </Group>
 </Canvas>;
}

export function Preview({project,w,h}:{project:Project;w:number;h:number}){
 const {width,height,images}=layout(project,w,h);
 return <View style={{width,height,alignSelf:'center',overflow:'hidden',backgroundColor:project.paper}}>
  {images.map(({photo,box},i)=><View key={i} style={{position:'absolute',left:box.x,top:box.y}}>
   <Picture photo={photo} width={box.width} height={box.height}/>
  </View>)}
  {project.layers.map((layer,i)=>{
   if(layer.kind==='text')return <Label key={i} layer={layer} width={width} height={height}/>;
   const box=stickerBox(layer,width,height);
   return <View key={i} style={{position:'absolute',overflow:'hidden',left:box.x,top:box.y,width:box.width,height:box.height,borderRadius:box.radius,transform:[{rotate:layer.rotation+'deg'}]}}>
    <View style={{position:'absolute',left:(box.width-box.imageWidth)/2,top:(box.height-box.imageHeight)/2}}>
     <Picture photo={layer.photo} width={box.imageWidth} height={box.imageHeight}/>
    </View>
   </View>;
  })}
 </View>;
}
