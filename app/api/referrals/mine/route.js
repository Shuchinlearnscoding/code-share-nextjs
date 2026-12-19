import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { listUserInviteCodes, createUserInviteCode } from '@/lib/referralData';
import { VALIDATION_MESSAGES } from '@/lib/inviteCodeFormat';
import { MAX_USE_LIMIT, parseUseLimit } from '@/lib/codeAvailability';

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
  const campaignId = typeof body?.campaignId === 'string' ? body.campaignId.trim() || null : null;

  if ((!platformId && !platformName) || !value) {
    return NextResponse.json({ message: '平台與邀請碼為必填' }, { status: 400 });
  }

  const useLimit = parseUseLimit(body?.useLimit);
  if (useLimit.error) {
    return NextResponse.json(
      { code: useLimit.error, message: `限用次數需為 1 到 ${MAX_USE_LIMIT} 的整數，或留空` },
      { status: 400 },
    );
  }

  const result = await createUserInviteCode(user.id, {
    platformId,
    platformName,
    value,
    expiresAt,
    activityDescription,
    useLimit: useLimit.value,
    campaignId,
  });

  if (result.error === 'platform_not_found') {
    return NextResponse.json({ message: '此平台尚未支援新增邀請碼，請選擇清單中的平台' }, { status: 400 });
  }
  if (result.error === 'platform_name_too_long') {
    return NextResponse.json({ code: result.error, message: '平台名稱太長了' }, { status: 400 });
  }
  if (result.error === 'platform_rejected') {
    return NextResponse.json(
      {
        code: result.error,
        message: result.reason
          ? `「${result.platformName}」未通過審核：${result.reason}`
          : `「${result.platformName}」未通過審核，目前無法新增`,
      },
      { status: 400 },
    );
  }
  if (result.error === 'platform_inactive') {
    return NextResponse.json(
      { code: result.error, message: `「${result.platformName}」目前已停止收錄` },
      { status: 400 },
    );
  }
  if (result.error === 'too_many_requests') {
    return NextResponse.json(
      {
        code: result.error,
        message: `您已有 ${result.limit} 個新平台在等待審核，請等審核完成後再新增`,
      },
      { status: 429 },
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
      {
        code: result.error,
        message: result.limit
          ? `此活動每位貢獻者最多可新增 ${result.limit} 組`
          : '此平台的邀請碼已達上限（2 組）',
      },
      { status: 409 },
    );
  }
  if (result.error === 'campaign_required') {
    return NextResponse.json(
      { code: result.error, message: '此產品須選擇有效活動才能新增，沒有開放中的活動時無法提交' },
      { status: 409 },
    );
  }
  if (result.error === 'campaign_not_found') {
    return NextResponse.json(
      { code: result.error, message: '此活動已結束或不屬於所選產品，請重新選擇' },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { inviteCode: result.inviteCode, pendingReview: Boolean(result.pendingReview) },
    { status: 201 },
  );
}
