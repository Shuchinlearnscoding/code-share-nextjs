import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { loadPlatformCodes } from '@/lib/brandServer';

export const dynamic = 'force-dynamic';

// The codes on one platform, so an admin can move a confirmed one elsewhere.
export async function GET(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const { id } = await params;
  return NextResponse.json({ codes: await loadPlatformCodes(id) });
}
