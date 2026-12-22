import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard, Modal as NativeModal, type ModalProps, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../i18n/language-provider';
import { C, R } from '../../theme/theme';
import { createDialogs } from './dialog-store';

const dialogs = createDialogs();
export const showDialog = dialogs.show;
type Dialog = NonNullable<ReturnType<typeof dialogs.current>>;

function Card({dialog}: {dialog: Dialog}) {
  const t = useTranslation();
  useLayoutEffect(() => { Keyboard.dismiss(); }, [dialog]);
  const cancel = () => dialogs.cancel(dialog);
  const actions = dialog.actions.length ? dialog.actions : [{text: t('Listo')}];
  return <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={cancel}>
    <Pressable accessible={false} style={stylesFill} onPress={cancel}/>
    <View style={styles.card}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.title}>{dialog.title}</Text>
        {!!dialog.message && <Text selectable style={styles.message}>{dialog.message}</Text>}
        <View style={styles.actions}>
          {actions.map(action => {
            const secondary = action.style === 'cancel';
            return <Pressable key={action.text} accessibilityRole="button"
              onPress={() => dialogs.finish(dialog, action)}
              style={({pressed}) => [styles.button, secondary && styles.secondary,
                action.style === 'destructive' && styles.danger, pressed && styles.pressed]}>
              <Text style={[styles.label, secondary && styles.light]}>{action.text}</Text>
            </Pressable>;
          })}
        </View>
      </ScrollView>
    </View>
  </View>;
}

export function DialogRoot() {
  const dialog = useSyncExternalStore(dialogs.subscribe, () => dialogs.current());
  if (!dialog) return null;
  return <NativeModal transparent animationType="fade" onRequestClose={() => dialogs.cancel(dialog)}>
    <Card dialog={dialog}/>
  </NativeModal>;
}

// A native sheet sits above the entire React root. Render inside the top sheet
// so iOS never has to present a second controller from the same parent.
export function Modal({visible = true, children, onRequestClose, ...props}: ModalProps) {
  const [host] = useState(() => Symbol());
  useLayoutEffect(() => visible ? dialogs.mount(host) : undefined, [visible, host]);
  const dialog = useSyncExternalStore(dialogs.subscribe, () => dialogs.current(host));
  return <NativeModal {...props} visible={visible}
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
  pressed: {opacity:0.75},
  label: {fontFamily:'Inter_600SemiBold', fontSize:15, color:C.black, textAlign:'center'},
  light: {color:C.ink},
});
