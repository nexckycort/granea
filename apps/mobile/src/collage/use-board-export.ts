import {useState} from 'react';
import {showDialog} from '../components/ui/dialog';
import {haptic} from '../components/ui/haptics';
import {showToast} from '../components/ui/toast';
import {useTranslation} from '../i18n/language-provider';
import {reportError} from '../lib/report-error';
import {backdrop,dimensions,onPage,type Board} from './composition';
import {exportReview} from './carousel';
import type {Scale} from './resolution';
import {saveCollage} from './save';

type Options={
 board?:Board;scale:Scale;busy:boolean;wait:(value:boolean)=>void;show:(value:boolean)=>void;
 jump:(page:number)=>void;project:{flush:()=>Promise<boolean>};
};
export function useBoardExport({board,scale,busy,wait,show,jump,project}:Options){
 const t=useTranslation();
 const [resume,checkpoint]=useState<{board:Board;requested:Scale;saved:number;scale:Scale}>();
 const earlier=resume&&resume.board===board&&resume.requested===scale?resume:undefined;
 async function save(confirmed=false):Promise<void>{
  if(!board||busy)return;
  const {first}=exportReview(board,scale);
  const [w,h]=dimensions[board.ratio],pages=board.pages;
  if(!confirmed&&first!==undefined&&!earlier){
   showDialog(t('Faltan fotos'),t('¿Quieres completar los espacios pendientes o exportar ahora?'),[
    {text:t('Completar'),style:'cancel',onPress:()=>{show(false);jump(first);}},{text:t('Exportar'),onPress:()=>void save(true)}]);return;
  }
  for(let i=0;i<board.pages;i++){
   if(!backdrop(board,i).value&&!board.items.some(item=>(item.photo||item.text)&&onPage(item,board.ratio,i))){
    show(false);jump(i);haptic('warn');showToast(t('Agrega una foto en cada página.'));return;
   }
  }
  wait(true);
  let done=earlier?.saved??0;
  try{
   await project.flush();
   const used=await saveCollage(board,{scale,resume:earlier,onPage:(saved,actual)=>{done=saved;checkpoint({board,requested:scale,saved,scale:actual});}});
   checkpoint(undefined);
   if(used<scale)showDialog(t('Exportación completada'),t('La memoria no alcanzó para esa resolución. Se exportó a {width} × {height} px.',{width:w*used,height:h*used}));
   else{haptic('success');showToast(t('Exportación completada'));}
   show(false);
  }catch(error){
   if(!done){
    reportError('collage-export',error);
    showDialog(t('No se pudo completar la exportación.'),t(error instanceof Error?error.message:String(error)));
   }
   else{
    reportError('collage-export',error);
    showDialog(t('No se pudo completar la exportación.'),t('Se guardaron {saved} de {total} páginas. Puedes continuar sin repetirlas.',{saved:done,total:pages}));
   }
  }finally{wait(false);}
 }
 return {save,earlier,checkpoint};
}
