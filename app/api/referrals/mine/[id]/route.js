import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import {
  setUserInviteCodeStatus,
  updateUserInviteCode,
  softDeleteUserInviteCode,
  reactivateReportedInviteCode,
  setUserInviteCodeExhausted,
} from '@/lib/referralData';
import { VALIDATION_MESSAGES } from '@/lib/inviteCodeFormat';
import { MAX_USE_LIMIT, parseUseLimit } from '@/lib/codeAvailability';

export const dynamic = 'force-dynamic';

async function requireUser() {
  const { data: session } = await getAuth().getSession();
  return session?.user ?? null;
}

export async function PATCH(request, { params }) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);

  let inviteCode;

  if (body?.action === 'reactivate') {
    // Owner confirms the code still works: clears its reports and puts it back up.
    inviteCode = await reactivateReportedInviteCode(user.id, id);
  } else if (body?.action === 'markExhausted' || body?.action === 'unmarkExhausted') {
    // Only the owner can say a code is used up; copies by visitors never do.
    inviteCode = await setUserInviteCodeExhausted(user.id, id, body.action === 'markExhausted');
  } else if (body?.status) {
    if (!['active', 'inactive'].includes(body.status)) {
      return NextResponse.json({ message: '無效的狀態' }, { status: 400 });
    }
    inviteCode = await setUserInviteCodeStatus(user.id, id, body.status);
  } else {
    // The edit form sends `value` (code or URL), as POST does; `code` is the
    // older name. updateUserInviteCode reads `value`.
    const value = (body?.value ?? body?.code ?? '').trim();
    if (!value) {
      return NextResponse.json({ message: '邀請碼為必填' }, { status: 400 });
    }
    // Absent key = keep the current limit; blank/null = no limit.
    let useLimit;
    if (body && Object.prototype.hasOwnProperty.call(body, 'useLimit')) {
      const parsedLimit = parseUseLimit(body.useLimit);
      if (parsedLimit.error) {
        return NextResponse.json(
          { code: parsedLimit.error, message: `限用次數需為 1 到 ${MAX_USE_LIMIT} 的整數，或留空` },
          { status: 400 },
        );
      }
      useLimit = parsedLimit.value;
    }
    const updated = await updateUserInviteCode(user.id, id, {
      value,
      expiresAt: body?.expiresAt || null,
      activityDescription: body?.activityDescription?.trim() || null,
      useLimit,
    });

    if (updated?.error === 'invalid_value') {
      return NextResponse.json(
        { code: updated.error, detail: updated.detail, message: VALIDATION_MESSAGES[updated.detail] || '格式不正確' },
        { status: 400 },
      );
    }

    if (updated?.error === 'duplicate_code') {
      return NextResponse.json(
        { code: updated.error, message: '您已經有一組一樣的邀請碼了' },
        { status: 409 },
      );
    }
    if (updated?.error === 'campaign_not_found') {
      return NextResponse.json(
        { code: updated.error, message: '此活動資料已不存在，無法更新這筆提交' },
        { status: 409 },
      );
    }

    inviteCode = updated?.inviteCode ?? null;
  }

  if (!inviteCode) {
    return NextResponse.json({ message: '找不到邀請碼' }, { status: 404 });
  }

  return NextResponse.json({ inviteCode });
}

export async function DELETE(_request, { params }) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const ok = await softDeleteUserInviteCode(user.id, id);

  if (!ok) {
    return NextResponse.json({ message: '找不到邀請碼' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
