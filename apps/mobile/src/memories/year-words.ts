import type {Translate} from '../i18n/copy';
import type {Photo} from '../editor/model';
import type {YearWords} from './year-layout';

/** The sentences on the pages. `now` tells a year that is over from the one still running. */
export function yearWords(year:string,photos:readonly Photo[],counts:readonly number[],language:string,t:Translate,now:Date):YearWords{
 const long=new Intl.DateTimeFormat(language,{month:'long'}),narrow=new Intl.DateTimeFormat(language,{month:'narrow'});
 const day=(month:number)=>new Date(2024,month,15);
 const month=(index:number)=>long.format(day(index));
 const total=(count:number)=>t(count===1?'{count} foto':'{count} fotos',{count});
 const months=counts.filter(Boolean).length;
 const most=Math.max(...counts),busiest=counts.filter(count=>count===most).length===1;
 const favorites=photos.filter(photo=>photo.favorite).length;
 const summary=total(photos.length)+' · '+t(months===1?'{count} mes':'{count} meses',{count:months});
 return {
  year,month,photos:total,summary,
  initial:index=>narrow.format(day(index)),
  kicker:t('Tu año en fotos'),
  closing:t(Number(year)<now.getFullYear()?'Así fue tu año':'Tu año hasta hoy'),
  stats:[
   summary,
   ...(months>1&&busiest?[t('Más fotos en {month}',{month:month(counts.indexOf(most))})]:[]),
   ...(favorites?[t(favorites===1?'{count} foto favorita':'{count} fotos favoritas',{count:favorites})]:[]),
  ],
 };
}
