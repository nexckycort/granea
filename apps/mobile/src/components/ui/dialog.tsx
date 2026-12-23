import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard, Modal as NativeModal, Platform, type ModalProps, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../i18n/language-provider';
import { C, R } from '../../theme/theme';
import { createDialogs } from './dialog-store';
import { createModalGate } from './modal-gate';
import { Press } from './press';

const dialogs = createDialogs();
export const showDialog = dialogs.show;
const gate = createModalGate();
type Dialog = NonNullable<ReturnType<typeof dialogs.current>>;

function Card({dialog}: {dialog: Dialog}) {
  const t = useTranslation();
  useLayoutEffect(() => { Keyboard.dismiss(); }, [dialog]);
  const cancel = () => dialogs.cancel(dialog);
  const actions = dialog.actions.length ? dialog.actions : [{text: t('Listo')}];
  // One button leads: the last one that does not cancel, or the only one there is.
  const primary = actions.length === 1 ? actions[0] : actions.findLast(action => action.style !== 'cancel');
  return <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={cancel}>
    <Pressable accessible={false} style={stylesFill} onPress={cancel}/>
    <View style={styles.card}>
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
    </View>
  </View>;
}

/** Whether a sheet or another modal covers the screens. Dialogs do not count. */
export const useModalOpen = () => useSyncExternalStore(dialogs.subscribe, dialogs.covered);

/** Whether a modal can be on screen now. Only iOS has to wait for the previous one to leave. */
function usePresentation(visible: boolean) {
  const [id] = useState(() => Symbol());
  const presented = useSyncExternalStore(gate.subscribe, () => gate.presented(id));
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
export function Modal({visible = true, children, onRequestClose, onDismiss, ...props}: ModalProps) {
  const {shown, closed} = usePresentation(visible);
  const [host] = useState(() => Symbol());
  useLayoutEffect(() => shown ? dialogs.mount(host) : undefined, [shown, host]);
  const dialog = useSyncExternalStore(dialogs.subscribe, () => dialogs.current(host));
  return <NativeModal {...props} visible={shown}
    onDismiss={() => { closed(); onDismiss?.(); }}
    onRequestClose={event => dialog ? dialogs.cancel(dialog) : onRequestClose?.(event)}>
    <View style={styles.fill} importantForAccessibility={dialog ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={!!dialog}>{children}</View>
    {dialog && <Card dialog={dialog}/>}
  </NativeModal>;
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
