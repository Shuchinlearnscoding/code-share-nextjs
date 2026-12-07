import { NextResponse } from 'next/server';
import { recordInviteCodeUsage } from '@/lib/referralData';

// 'reported' used to be accepted here and silently dropped. Reports now go to
// /api/referrals/report, which requires a signed-in user and counts them.
const SUPPORTED_EVENTS = new Set(['used']);

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const body = await request.json().catch(() => null);

  if (!body?.inviteCodeId || !SUPPORTED_EVENTS.has(body.eventType)) {
    return NextResponse.json({ message: '事件資料不完整' }, { status: 400 });
  }

  const result = await recordInviteCodeUsage(body.inviteCodeId);

  if (!result) {
    return NextResponse.json({ message: '找不到此邀請碼' }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    persisted: true,
    event: {
      inviteCodeId: result.inviteCodeId,
      eventType: body.eventType,
      usageCount: result.usageCount,
      createdAt: new Date().toISOString(),
    },
  });
}
