import { NextResponse } from 'next/server';
import { getCampaignSql } from '@/lib/campaignServer';
import { hasAnyCampaign, listEffectiveCampaigns } from '@/lib/campaignData';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const productId = new URL(request.url).searchParams.get('productId')?.trim();
  if (!productId) return NextResponse.json({ campaigns: [] });
  const sql = getCampaignSql();
  const [campaigns, hasCampaigns] = await Promise.all([
    listEffectiveCampaigns(sql, productId),
    hasAnyCampaign(sql, productId),
  ]);
  return NextResponse.json({ campaigns, hasCampaigns });
}
