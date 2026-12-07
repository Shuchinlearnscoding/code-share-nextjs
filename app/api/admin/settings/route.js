import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { getSettings, updateSettings, SETTING_DEFS } from '@/lib/appSettings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 403 });
  }

  return NextResponse.json({ settings: await getSettings() });
}

export async function PATCH(request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const result = await updateSettings(body?.settings, admin.email);

  if (result.error === 'unknown_setting') {
    return NextResponse.json({ message: `未知的設定項目：${result.key}` }, { status: 400 });
  }

  if (result.error === 'invalid_value') {
    const def = SETTING_DEFS[result.key];
    return NextResponse.json(
      { message: `「${def?.label || result.key}」必須是 ${def?.min}–${def?.max} 之間的整數` },
      { status: 400 },
    );
  }

  return NextResponse.json({ settings: result.settings });
}
