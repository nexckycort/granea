import { Redirect, router } from 'expo-router';
import { useEditing } from '../editor/editing-provider';
import { HistoryScreen } from '../editor/history-screen';
import { addStep } from '../editor/model';
import { useCatalog } from '../library/catalog-provider';
export default function History() {
  const { savePhoto } = useCatalog();
  const { active, setEditorVersion } = useEditing();
  if (!active) return <Redirect href="/" />;
  return (
    <HistoryScreen
      photo={active}
      onBack={() => router.back()}
      onRestore={(step) => {
        savePhoto(addStep(active, step.edit, 'Restaurar · ' + step.name));
        setEditorVersion((v) => v + 1);
        router.back();
      }}
    />
  );
}
