import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { requestAccountDeletion } from '@/lib/userProfile';

export const dynamic = 'force-dynamic';

export async function POST() {
  const { data: session } = await getAuth().getSession();
  const user = session?.user;
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const result = await requestAccountDeletion(user.id, user.email);

  if (result.alreadyPending) {
    return NextResponse.json({ alreadyPending: true });
  }

  return NextResponse.json({ ok: true, requestedAt: result.request.requestedAt });
}
