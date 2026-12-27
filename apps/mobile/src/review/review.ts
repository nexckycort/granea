import Constants from 'expo-constants';
import {AppState,Linking,Platform} from 'react-native';
import {createQueue} from '../lib/serial';
import {loadReviewState,saveReviewState} from '../library/storage';
import {asked,countExport,decodeReview,shouldAsk,type ReviewState} from './review-policy';

const inOrder=createQueue();
// Only the next dialog check can reuse a successful export's committed count.
let pendingReview:ReviewState|undefined;
/** Time for the export dialog to leave the screen, because the store draws its own over the app. */
const settle=700;

function quietly(work:()=>Promise<void>){
 void inOrder(work).catch((error:unknown)=>{
  console.warn('Granea: review request unavailable',error instanceof Error?error.message:error);
 });
}

export function noteExport(saved:boolean){
 quietly(async()=>{
  pendingReview=undefined;
  const now=Date.now();
  const next=countExport(await loadReviewState(now),saved,now);
  await saveReviewState(next);
  if(saved)pendingReview=next;
 });
}

/**
 * Asks the store for its own rating dialog when the policy allows it. The store decides whether to show it.
 * Nothing in the app waits for it or reports a failure.
 */
export function askForReview(){
 quietly(async()=>{
  const committed=pendingReview;
  pendingReview=undefined;
  const version=Constants.expoConfig?.version??'';
  const now=Date.now();
  const state=committed?decodeReview(committed,now):await loadReviewState(now);
  if(!shouldAsk(state,version,Date.now()))return;
  const store=await import('expo-store-review');
  if(!await store.isAvailableAsync())return;
  await new Promise(resolve=>setTimeout(resolve,settle));
  if(AppState.currentState!=='active')return;
  // Saved first, so a store that fails or never answers is not asked again after every export.
  await saveReviewState(asked(version,Date.now()));
  store.requestReview().catch((error:unknown)=>{
   console.warn('Granea: review request unavailable',error instanceof Error?error.message:error);
  });
 });
}

/** Opens the page of Granea in the store. Another app does it, so it works without network permission. */
export async function openStorePage(){
 if(Platform.OS==='ios')return Linking.openURL('https://apps.apple.com/app/id6849862372?action=write-review');
 try{await Linking.openURL('market://details?id=cc.evuo.granea');}
 catch{await Linking.openURL('https://play.google.com/store/apps/details?id=cc.evuo.granea');}
}
