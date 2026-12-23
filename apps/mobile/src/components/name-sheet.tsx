import { useRef, useState, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';
import { Button, Sheet, s } from '../components/ui/ui';
import { useTranslation } from '../i18n/language-provider';
import { C } from '../theme/theme';
export function NameSheet({
  title,
  placeholder,
  onSave,
  onClose,
}: {
  title: string;
  placeholder: string;
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const t = useTranslation();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [newName, setNewName] = useState('');
  return (
    // Android ignores a focus request that arrives before the window of the sheet is ready, and then shows no keyboard.
    <Sheet visible title={title} onClose={onClose} onEntered={() => input.current?.focus()}>
      <TextInput cursorColor={C.amber} selectionColor={C.amber}
        placeholder={placeholder}
        placeholderTextColor={C.faint}
        ref={input}
        returnKeyType="done"
        onSubmitEditing={() => { if (newName.trim()) onSave(newName.trim()); }}
        value={newName}
        onChangeText={setNewName}
        style={s.textInput}
      />
      <View style={{ height: 14 }} />
      <Button disabled={!newName.trim()} onPress={() => onSave(newName.trim())}>
        {t('Guardar')}
      </Button>
    </Sheet>
  );
}
