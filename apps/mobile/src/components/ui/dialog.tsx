import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard, Modal as NativeModal, Platform, type ModalProps, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from '../../i18n/language-provider';
import { C, R } from '../../theme/theme';
import { createDialogs } from './dialog-store';
import { createModalGate } from './modal-gate';
import { dur, ease } from './motion';
import { Press } from './press';
import { ToastArea } from './toast';

const dialogs = createDialogs();
export const showDialog = dialogs.show;
const gate = createModalGate();
type Dialog = NonNullable<ReturnType<typeof dialogs.current>>;

function Card({dialog}: {dialog: Dialog}) {
  const t = useTranslation();
  const shown = useSharedValue(0);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    Keyboard.dismiss();
    shown.set(0);
    shown.set(withTiming(1, {duration: dur.base, easing: ease.out}));
  }, [dialog, shown]);
  const fade = useAnimatedStyle(() => ({opacity: shown.get()}));
  const grow = useAnimatedStyle(() => ({transform: [{scale: reduced ? 1 : .94 + .06 * shown.get()}]}));
  const cancel = () => dialogs.cancel(dialog);
  const actions = dialog.actions.length ? dialog.actions : [{text: t('Listo')}];
  // One button leads: the last one that does not cancel, or the only one there is.
  const primary = actions.length === 1 ? actions[0] : actions.findLast(action => action.style !== 'cancel');
  return <Animated.View style={[styles.overlay, fade]} accessibilityViewIsModal onAccessibilityEscape={cancel}>
    <Pressable accessible={false} style={stylesFill} onPress={cancel}/>
    <Animated.View style={[styles.card, grow]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.title}>{dialog.title}</Text>
        {!!dialog.message && <Text selectable style={styles.message}>{dialog.message}</Text>}
        <View style={styles.actions}>
          {actions.map(action => {
            const danger = action.style === 'destructive';
            const secondary = !danger && action !== primary;
            return <Press key={action.text} accessibilityRole="button" haptic={danger ? 'warn' : undefined}
              onPress={() => dialogs.finish(dialog, action)}
              style={[styles.button, secondary && styles.secondary, danger && styles.danger]}>
              <Text style={[styles.label, secondary && styles.light]}>{action.text}</Text>
            </Press>;
          })}
        </View>
      </ScrollView>
    </Animated.View>
  </Animated.View>;
}

/** Whether a sheet or another modal covers the screens. Dialogs do not count. */
export const useModalOpen = () => useSyncExternalStore(dialogs.subscribe, dialogs.covered);

/** Whether anything covers the screens, dialogs included. */
export const useScreenCovered = () => useSyncExternalStore(dialogs.subscribe, () => dialogs.covered() || !!dialogs.current());

/** Whether a modal can be on screen now. Only iOS has to wait for the previous one to leave. */
function usePresentation(visible: boolean, leaving = false) {
  const [id] = useState(() => Symbol());
  const presented = useSyncExternalStore(gate.subscribe, () => gate.presented(id));
  // In a cleanup, so it runs before a modal of the same commit asks to be presented.
  useLayoutEffect(() => {
    if (!visible || leaving || Platform.OS !== 'ios') return undefined;
    gate.stay(id);
    return () => gate.leave(id);
  }, [visible, leaving, id]);
  useLayoutEffect(() => visible && Platform.OS === 'ios' ? gate.open(id) : undefined, [visible, id]);
  return {shown: visible && (presented || Platform.OS !== 'ios'), closed: () => gate.closed(id)};
}

export function DialogRoot() {
  const dialog = useSyncExternalStore(dialogs.subscribe, () => dialogs.current());
  return dialog ? <DialogWindow dialog={dialog}/> : null;
}

function DialogWindow({dialog}: {dialog: Dialog}) {
  const {shown} = usePresentation(true);
  return <NativeModal visible={shown} transparent animationType="fade" onRequestClose={() => dialogs.cancel(dialog)}>
    <Card dialog={dialog}/>
  </NativeModal>;
}

// A native sheet sits above the entire React root. Render inside the top sheet
// so iOS never has to present a second controller from the same parent.
// A modal that is `leaving` still shows its exit, and dialogs and toasts already belong to what is behind it.
export function Modal({visible = true, leaving = false, children, onRequestClose, onDismiss, ...props}: ModalProps & {leaving?: boolean}) {
  const {shown, closed} = usePresentation(visible, leaving);
  const [host] = useState(() => Symbol());
  const hosting = shown && !leaving;
  useLayoutEffect(() => hosting ? dialogs.mount(host) : undefined, [hosting, host]);
  const dialog = useSyncExternalStore(dialogs.subscribe, () => dialogs.current(host));
  return <NativeModal {...props} visible={shown}
    onDismiss={() => { closed(); onDismiss?.(); }}
    onRequestClose={event => dialog ? dialogs.cancel(dialog) : onRequestClose?.(event)}>
    <View style={styles.fill} importantForAccessibility={dialog ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={!!dialog}>{children}</View>
    <Toasts host={host}/>
    {dialog && <Card dialog={dialog}/>}
  </NativeModal>;
}

/** Shows toasts in the window on top. A native modal hides everything the root view draws. */
export function Toasts({host}: {host?: symbol}) {
  const top = useSyncExternalStore(dialogs.subscribe, () => dialogs.top() === host);
  return <ToastArea active={top}/>;
}

const stylesFill = {position:'absolute', top:0, bottom:0, left:0, right:0} as const;
const styles = StyleSheet.create({
  fill: {flex: 1},
  overlay: {...stylesFill, backgroundColor:'#0009', justifyContent:'center', alignItems:'center', padding:22},
  card: {width:'100%', maxWidth:400, maxHeight:'88%', backgroundColor:C.panel, borderRadius:R.large, borderWidth:1, borderColor:C.line, overflow:'hidden'},
  content: {padding:22, gap:14},
  title: {fontFamily:'InstrumentSerif_400Regular_Italic', fontSize:34, color:C.paper},
  message: {fontFamily:'Inter_400Regular', fontSize:15, lineHeight:23, color:C.sand},
  actions: {flexDirection:'row', flexWrap:'wrap', gap:10, marginTop:8},
  button: {flexGrow:1, minWidth:'40%', maxWidth:'100%', minHeight:49, padding:12, justifyContent:'center', backgroundColor:C.paper, borderRadius:R.medium},
  secondary: {backgroundColor:C.raised},
  danger: {backgroundColor:C.danger},
  label: {fontFamily:'Inter_600SemiBold', fontSize:15, color:C.black, textAlign:'center'},
  light: {color:C.ink},
});
