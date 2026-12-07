import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { reportInviteCode } from '@/lib/referralData';
import { getReportSuspendThreshold } from '@/lib/appSettings';

export const dynamic = 'force-dynamic';

// Lets the client show "N 人回報後自動下架" without hardcoding the number.
// The value is the one an admin set at /admin/settings.
export async function GET() {
  return NextResponse.json({ threshold: await getReportSuspendThreshold() });
}

export async function POST(request) {
  const { data: session } = await getAuth().getSession();
  const user = session?.user ?? null;

  // Reports are only counted per account: that is what makes "enough people
  // reported it" mean anything, so an anonymous visitor is asked to sign in.
  if (!user) {
    return NextResponse.json(
      { code: 'login_required', message: '請先登入才能回報邀請碼' },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const inviteCodeId = body?.inviteCodeId?.trim();

  if (!inviteCodeId) {
    return NextResponse.json({ message: '缺少邀請碼 ID' }, { status: 400 });
  }

  const threshold = await getReportSuspendThreshold();

  const result = await reportInviteCode({
    inviteCodeId,
    reporterUserId: user.id,
    reason: body?.reason,
    threshold,
  });

  if (result.error === 'code_not_found') {
    return NextResponse.json({ code: result.error, message: '找不到此邀請碼' }, { status: 404 });
  }
  if (result.error === 'own_code') {
    return NextResponse.json(
      { code: result.error, message: '這是您自己的邀請碼，無法回報' },
      { status: 400 },
    );
  }
  if (result.error === 'already_reported') {
    return NextResponse.json(
      { code: result.error, message: '您已回報過此邀請碼', threshold },
      { status: 409 },
    );
  }

  return NextResponse.json(result, { status: 201 });
}
