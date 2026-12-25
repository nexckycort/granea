import {AppState} from 'react-native';
import {reportError} from '../lib/report-error';
import {decodeWidgetState,widgetSource} from './widget-plan';
import {widgetModule} from './widget-module';
import {createWidgetSync} from './widget-sync';

/** Enough for a widget that fills the screen of a phone. */
const longSide=1024;

/** Undefined in builds without the widget. */
export const photoWidget=widgetModule&&createWidgetSync({
 installed:()=>widgetModule!.isInstalled(),
 read:async()=>decodeWidgetState(await widgetModule!.read()),
 publish:(state,rendered)=>widgetModule!.publish(JSON.stringify(state),[...rendered.keys()],[...rendered.values()]),
 clear:()=>widgetModule!.clear(),
 render:async photo=>{
  const {renderFile}=await import('../render/engine');
  const source=widgetSource(photo);
  return renderFile(source,source.edit,{format:'JPEG',size:'Original',quality:85,info:false,haptics:false},undefined,longSide);
 },
 pause:()=>new Promise(resolve=>setTimeout(resolve,60)),
 active:()=>AppState.currentState==='active',
 report:error=>{
  reportError('widget',error);
  console.warn('Granea: could not update the widget',error instanceof Error?error.message:error);
 },
});
