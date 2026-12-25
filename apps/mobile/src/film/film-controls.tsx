import {Control} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {filmPush,pushRange,stockHalation,type FilmId} from './stocks';

type Development={push?:number;halation?:number};

export function PushControl({film,push,onChange}:{film:FilmId;push?:number;onChange:(push:number)=>void}){
 const t=useTranslation();
 return <Control name={t('Revelado forzado (pasos)')} value={filmPush(film,push)} {...pushRange(film)} resetValue={0} onChange={onChange}/>;
}

/** How a simulated film is developed. An untouched glow is not stored, so it follows the film. */
export function FilmControls({film,push,halation,onChange}:Development&{film:FilmId;onChange:(patch:Development)=>void}){
 const t=useTranslation();
 const own=stockHalation(film);
 return <>
  <PushControl film={film} push={push} onChange={value=>onChange({push:value||undefined})}/>
  <Control name={t('Halación')} value={halation??own} min={0} max={100} resetValue={own} onChange={value=>onChange({halation:value===own?undefined:value})}/>
 </>;
}
