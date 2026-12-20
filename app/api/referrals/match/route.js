import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { hasNeonAuthSessionCookie } from '@/lib/neonAuthCookie';
import { matchReferralCode } from '@/lib/referralData';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const platformId = searchParams.get('platformId');
  const query = searchParams.get('q');
  const excludeIds = searchParams.get('excludeIds')?.split(',').filter(Boolean) || [];

  // A signed-in visitor never gets back a code they have reported themselves.
  let viewerUserId = null;
  if (hasNeonAuthSessionCookie(request.cookies)) {
    const { data: session } = await getAuth().getSession();
    viewerUserId = session?.user?.id ?? null;
  }

  const match = await matchReferralCode({ platformId, query, excludeIds, viewerUserId });

  if (!match) {
    return NextResponse.json(
      {
        message: '找不到可用的邀請碼',
      },
      { status: 404 },
    );
  }

  return NextResponse.json({
    inviteCode: match,
  });
}
