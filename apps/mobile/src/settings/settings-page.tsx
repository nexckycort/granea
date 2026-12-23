import { router } from 'expo-router';
import { showDialog } from '../components/ui/dialog';
import { useEditing } from '../editor/editing-provider';
import { type Settings } from '../editor/model';
import { useTranslation } from '../i18n/language-provider';
import { useCatalog } from '../library/catalog-provider';
import {
  SettingsScreen,
  type SettingsRoute,
} from '../settings/settings-screen';
const paths = {
  settings: '/settings',
  preferences: '/settings/preferences',
  color: '/settings/color',
  exportSettings: '/settings/export',
  about: '/settings/about',
  license: '/settings/license',
} as const;
export function SettingsPage({ screen }: { screen: SettingsRoute }) {
  const { db, setDB } = useCatalog();
  const settings = db.settings;
  const { active } = useEditing();
  const t = useTranslation();
  function setPref(delta: Partial<Settings>) {
    setDB((d) => ({ ...d, settings: { ...d.settings, ...delta } }));
  }

  return (
    <SettingsScreen
      screen={screen}
      settings={settings}
      setPref={setPref}
      goBack={() => router.back()}
      setScreen={(next) => router.push(paths[next])}
      openBackup={() => router.push('/settings/backup')}
      openHistory={() => {
        if (active) router.push('/history');
        else
          showDialog(
            t('Historial de edición'),
            t('Abre una foto para acceder a su historial.'),
          );
      }}
    />
  );
}
