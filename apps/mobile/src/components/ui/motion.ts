import {Easing,Keyframe} from 'react-native-reanimated';

/** Durations in milliseconds. Exits are shorter than entrances so the app never holds the user back. */
export const dur={instant:90,fast:140,base:220,sheet:280,exit:200} as const;
export const ease={
 out:Easing.bezier(.22,1,.36,1),
 /** Sheets rise under a native window fade, so they must still be moving when it ends. */
 sheet:Easing.out(Easing.cubic),
 in:Easing.bezier(.4,0,1,1),
 inOut:Easing.bezier(.65,0,.35,1),
};
export const spring={
 snappy:{mass:1,stiffness:520,damping:40},
 gentle:{mass:1,stiffness:260,damping:30},
 bouncy:{mass:1,stiffness:340,damping:22},
} as const;

const rise=(distance:number)=>new Keyframe({
 from:{opacity:0,transform:[{translateY:distance}]},
 to:{opacity:1,transform:[{translateY:0}],easing:ease.out},
});
const fall=(distance:number)=>new Keyframe({
 from:{opacity:1,transform:[{translateY:0}]},
 to:{opacity:0,transform:[{translateY:distance}],easing:ease.in},
});
/** Bars and toasts come up from the bottom edge. */
export const enterBar=rise(64).duration(dur.sheet);
export const enterToast=rise(16).duration(dur.base);
export const exitToast=fall(16).duration(dur.exit);
/** Editor panels slide over the bar they replace. The distance covers the tallest one. */
export const enterPanel=new Keyframe({from:{transform:[{translateY:340}]},to:{transform:[{translateY:0}],easing:ease.sheet}}).duration(dur.sheet);
export const exitPanel=new Keyframe({from:{transform:[{translateY:0}]},to:{transform:[{translateY:340}],easing:ease.in}}).duration(dur.exit);
export const fadeOut=new Keyframe({from:{opacity:1},to:{opacity:0}}).duration(dur.fast);
export const enterHud=rise(-8).duration(dur.fast);
export const exitHud=fall(-8).duration(dur.exit);
