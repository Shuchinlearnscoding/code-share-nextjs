import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { listAdminPlatforms } from '@/lib/platformAdmin';
import { listReferralCategories } from '@/lib/referralData';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const [platforms, categories] = await Promise.all([listAdminPlatforms(), listReferralCategories()]);
  return NextResponse.json({ platforms, categories });
}
