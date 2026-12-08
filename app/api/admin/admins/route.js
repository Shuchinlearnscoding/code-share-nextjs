import { NextResponse } from 'next/server';
import { addAdmin, getAdminUser, listAdmins, removeAdmin } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

const ERRORS = {
  invalid_email: [400, 'Email 格式不正確'],
  already_admin: [409, '這個 Email 已經是管理員'],
  cannot_remove_self: [400, '不能移除自己的管理員權限'],
  not_found: [404, '找不到這位管理員'],
};

async function change(request, action) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);

  try {
    const result = await action(body?.email, admin.email);
    if (result.error) {
      const [status, message] = ERRORS[result.error];
      return NextResponse.json({ message }, { status });
    }
    return NextResponse.json({ admins: await listAdmins() });
  } catch (err) {
    console.error('[admin/admins] update failed', err);
    return NextResponse.json({ message: '更新失敗，請確認資料庫設定' }, { status: 500 });
  }
}

export function POST(request) {
  return change(request, addAdmin);
}

export function DELETE(request) {
  return change(request, removeAdmin);
}
