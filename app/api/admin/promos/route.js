import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { getPromoSql } from '@/lib/promoServer';
import { listAdminPromoCodes, savePromoCode } from '@/lib/promoData';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') || null;
  const result = await listAdminPromoCodes(getPromoSql(), { status });
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });

  const body = await request.json().catch(() => null);
  const result = await savePromoCode(getPromoSql(), body, { actorEmail: admin.email });
  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json(result, { status: 201 });
}
