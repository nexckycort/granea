import { useState } from 'react';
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
  const [newName, setNewName] = useState('');
  return (
    <Sheet visible title={title} onClose={onClose}>
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={C.faint}
        autoFocus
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
