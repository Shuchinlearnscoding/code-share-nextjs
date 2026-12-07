import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { listUserInviteCodes, createUserInviteCode } from '@/lib/referralData';
import { VALIDATION_MESSAGES } from '@/lib/inviteCodeFormat';

export const dynamic = 'force-dynamic';

async function requireUser() {
  const { data: session } = await getAuth().getSession();
  return session?.user ?? null;
}

export async function GET() {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const inviteCodes = await listUserInviteCodes(user.id);
  return NextResponse.json({ inviteCodes });
}

export async function POST(request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const platformId = body?.platformId?.trim();
  const platformName = body?.platformName?.trim();
  // One field: a plain code or a referral URL, decided per platform.
  const value = (body?.value ?? body?.code ?? '').trim();
  const expiresAt = body?.expiresAt || null;
  const activityDescription = body?.activityDescription?.trim() || null;

  if ((!platformId && !platformName) || !value) {
    return NextResponse.json({ message: '平台與邀請碼為必填' }, { status: 400 });
  }

  const result = await createUserInviteCode(user.id, {
    platformId,
    platformName,
    value,
    expiresAt,
    activityDescription,
  });

  if (result.error === 'platform_not_found') {
    return NextResponse.json({ message: '此平台尚未支援新增邀請碼，請選擇清單中的平台' }, { status: 400 });
  }
  if (result.error === 'platform_requested') {
    return NextResponse.json(
      {
        code: result.error,
        message: `我們還沒有「${platformName}」這個平台，已記錄您的需求，審核後會開放新增。請先從清單中選擇現有平台。`,
      },
      { status: 400 },
    );
  }
  if (result.error === 'invalid_value') {
    const hint = result.platform?.codeHint || result.platform?.codeExample;
    return NextResponse.json(
      {
        code: result.error,
        detail: result.detail,
        message: hint
          ? `${VALIDATION_MESSAGES[result.detail] || '格式不正確'}（${hint}）`
          : VALIDATION_MESSAGES[result.detail] || '格式不正確',
      },
      { status: 400 },
    );
  }
  if (result.error === 'duplicate_code') {
    return NextResponse.json(
      { code: result.error, message: '您已經新增過這組邀請碼了' },
      { status: 409 },
    );
  }
  if (result.error === 'limit_reached') {
    return NextResponse.json(
      { code: result.error, message: '此平台的邀請碼已達上限（2 組）' },
      { status: 409 },
    );
  }

  return NextResponse.json({ inviteCode: result.inviteCode }, { status: 201 });
}
