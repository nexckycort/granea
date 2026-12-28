/** Milliseconds of work after which touches, animations and drawing get their turn. */
const turnLength=16;
export const pause=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});

/**
 * Splits long work into short turns. Ask `due` after each small part and wait for `rest` when it says so.
 * It follows the clock because the same part takes several times longer on some phones.
 */
export function createTurns(){
 let started=Date.now();
 return {
  due:()=>Date.now()-started>=turnLength,
  async rest(){await pause();started=Date.now();},
 };
}
export type Turns=ReturnType<typeof createTurns>;
