import {
 AndroidHaptics,ImpactFeedbackStyle,NotificationFeedbackType,
 impactAsync,notificationAsync,performAndroidHapticsAsync,selectionAsync,
} from 'expo-haptics';
import {Platform} from 'react-native';

/**
 * tick: a value or choice moved one step. tap: a small action took effect. hold: a long press was
 * recognized. success and warn: something finished or was removed.
 */
export type Haptic='tick'|'tap'|'hold'|'success'|'warn';

const level=Platform.OS==='android'?Platform.Version:0;
const android:Record<Haptic,AndroidHaptics>={
 tick:level>=34?AndroidHaptics.Segment_Tick:AndroidHaptics.Clock_Tick,
 tap:AndroidHaptics.Context_Click,
 hold:AndroidHaptics.Long_Press,
 success:level>=30?AndroidHaptics.Confirm:AndroidHaptics.Context_Click,
 warn:level>=30?AndroidHaptics.Reject:AndroidHaptics.Long_Press,
};
const ios:Record<Haptic,()=>Promise<void>>={
 tick:selectionAsync,
 tap:()=>impactAsync(ImpactFeedbackStyle.Light),
 hold:()=>impactAsync(ImpactFeedbackStyle.Medium),
 success:()=>notificationAsync(NotificationFeedbackType.Success),
 warn:()=>notificationAsync(NotificationFeedbackType.Warning),
};

let enabled=true;
let last=0;
/** The catalog mirrors the saved preference here, so shared controls do not depend on the library. */
export function setHapticsEnabled(value:boolean){enabled=value;}

export function haptic(kind:Haptic){
 const now=Date.now();
 if(!enabled||now-last<50)return;
 last=now;
 (Platform.OS==='android'?performAndroidHapticsAsync(android[kind]):ios[kind]()).catch(()=>{});
}
