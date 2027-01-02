import {framedEdit,freshEdit,type Edit} from '../editor/model';

const original=JSON.stringify(freshEdit());

/** The stored preview has the original framing and no adjustments. Never reuse it for a transformed frame. */
export function previewPlan(edit:Edit){
 if(JSON.stringify(framedEdit(edit))!==original)return 'render-frame';
 return JSON.stringify(edit)===original?'reuse':'render-look';
}
