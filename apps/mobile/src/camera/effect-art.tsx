import {memo} from 'react';
import Svg,{Circle,Defs,Path,RadialGradient,Rect,Stop} from 'react-native-svg';
import type {EffectName} from './camera-effect';

const flecks=Array.from({length:160},(_,i)=>'M'+(i*73%59)+' '+(i*i*31%61)+'h.8').join('');
const stars=[[16,34,1],[42,22,.68],[30,13,.45],[38,45,.4]] as const;

export const EffectArt=memo(function EffectArt({name}:{name:EffectName}){
 const glow=name==='Resplandor';
 return <Svg width={58} height={58} viewBox="0 0 58 58">
  <Defs><RadialGradient id="glow" cx={glow?'50%':'0%'} cy="50%" r={glow?'50%':'90%'}>
   <Stop offset="0" stopColor="#fff6bd"/><Stop offset=".35" stopColor={glow?'#e8ab5f':'#ff7b16'}/><Stop offset="1" stopColor="#161316"/>
  </RadialGradient></Defs>
  {(glow||name==='Luces')&&<Rect width="58" height="58" fill="url(#glow)"/>}
  {(name==='Polvo'||name==='Grano')&&<Path d={flecks} stroke="#fcf3ee" strokeWidth={name==='Grano'?2:1} opacity={name==='Grano'?.38:.8}/>}
  {(name==='Destellos'||name==='Kira')&&stars.map(([x,y,k])=><Path key={x} transform={`translate(${x} ${y}) scale(${k})`} fill={name==='Kira'?'#f8c4ff':'#ffdea6'} d={name==='Kira'?'M0 -12Q1 -1 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -1 0 -12':'M0 -16L1  -1L15 0L1 1L0 16L-1 1L-15 0L-1 -1Z'}/>)}
  {name==='Ojo de pez'&&<Circle cx="29" cy="29" r="22" fill="url(#glow)" stroke="#d0ab89" strokeWidth="2"/>}
  {name==='Prisma'&&['#ff816e','#a7f8df','#aa92fc'].map((stroke,i)=><Path key={stroke} d="M24 10L6 43H42Z" x={i*5} fill="none" stroke={stroke} strokeWidth="2"/>)}
 </Svg>;
});
