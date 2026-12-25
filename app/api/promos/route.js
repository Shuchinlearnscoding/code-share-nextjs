import { NextResponse } from 'next/server';
import { getPromoSql } from '@/lib/promoServer';
import { listActivePromoCodes } from '@/lib/promoData';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const merchantSlug = searchParams.get('merchant') || null;
  const promos = await listActivePromoCodes(getPromoSql(), {
    now: new Date(),
    merchantSlug,
  });

  return NextResponse.json(
    { promos },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
