import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { recordInviteCodeUniqueUser, recordInviteCodeUsage } from '@/lib/referralData';

// 'reported' used to be accepted here and silently dropped. Reports now go to
// /api/referrals/report, which requires a signed-in user and counts them.
const SUPPORTED_EVENTS = new Set(['used']);

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const inviteCodeId = typeof body?.inviteCodeId === 'string' ? body.inviteCodeId.trim() : '';

  if (!inviteCodeId || !SUPPORTED_EVENTS.has(body.eventType)) {
    return NextResponse.json({ message: '事件資料不完整' }, { status: 400 });
  }

  const result = await recordInviteCodeUsage(inviteCodeId);

  if (!result) {
    return NextResponse.json({ message: '找不到此邀請碼' }, { status: 404 });
  }

  // The visitor's id comes from the session, never from the body. Anonymous
  // visitors still get a 200 — copying or opening the link must keep working
  // for them — they are just not counted as a unique user.
  let actorUserId = null;
  try {
    const { data: session } = await getAuth().getSession();
    actorUserId = session?.user?.id ?? null;
  } catch (error) {
    console.error('[referrals/events] session lookup failed', error);
  }

  const unique = await recordInviteCodeUniqueUser({ inviteCodeId, actorUserId });

  // `counted` says whether this request added this visitor to the code's
  // unique-user count. It is not a confirmed redemption. The raw usage
  // count is no longer echoed back to whoever clicked.
  return NextResponse.json({
    ok: true,
    persisted: true,
    event: {
      inviteCodeId: result.inviteCodeId,
      eventType: body.eventType,
      counted: unique.counted,
      countReason: unique.reason,
      createdAt: new Date().toISOString(),
    },
  });
}
