import { redirect } from 'next/navigation';
import { getAdminUser } from '@/lib/adminAuth';
import { getSettings, SETTING_DEFS } from '@/lib/appSettings';
import SettingsAdminClient from './SettingsAdminClient';
import '../admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const admin = await getAdminUser();
  if (!admin) {
    redirect('/auth/login');
  }

  let settings = null;
  let loadError = null;
  try {
    settings = await getSettings();
  } catch (err) {
    console.error('[admin/settings] failed to load settings', err);
    loadError = '無法載入設定，請確認資料庫連線設定';
  }

  // SETTING_DEFS holds getters, so hand the client plain serialisable fields.
  const defs = Object.values(SETTING_DEFS).map((def) => ({
    key: def.key,
    type: def.type,
    min: def.min ?? null,
    max: def.max ?? null,
    label: def.label,
    description: def.description,
  }));

  return <SettingsAdminClient defs={defs} initialSettings={settings} loadError={loadError} />;
}
