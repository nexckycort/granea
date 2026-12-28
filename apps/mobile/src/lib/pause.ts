/** Passed so that a pause cannot wait for the five minutes that idle work may be put off. */
const options={timeout:100};

/**
 * Gives way in the middle of a long calculation: touches, timers and React updates that are waiting run
 * first. It only hands over the thread. It does not wait for anything to be drawn.
 *
 * On Android `setTimeout(resolve,0)` waits for the next frame, up to 17 ms each time, which can take longer
 * than the calculation. Idle work starts as soon as nothing else waits. React Native adds ten seconds to
 * the timeout, so updates of React still go first, and a pause that waits that long gets its turn.
 *
 * Android stops timers while the app is in the background, but not idle work: calculations go on there.
 * Use `timerPause` around work on the GPU.
 */
export const pause=()=>new Promise<void>(resolve=>{
 // Bun has no idle callbacks.
 if(typeof requestIdleCallback==='function')requestIdleCallback(()=>{resolve();},options);
 else setTimeout(resolve,0);
});

/**
 * Gives way with a timer, for steps that draw on the GPU. On Android it waits for the next frame, and for
 * the app to return from the background. On iOS it does neither.
 */
export const timerPause=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});
