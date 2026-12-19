import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { getCampaignSql } from '@/lib/campaignServer';
import { listAdminCampaigns, saveCampaign } from '@/lib/campaignData';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  return NextResponse.json({ campaigns: await listAdminCampaigns(getCampaignSql()) });
}

export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  const body = await request.json().catch(() => null);
  const result = await saveCampaign(getCampaignSql(), body);
  if (result.error) return NextResponse.json({ message: result.error }, { status: 400 });
  return NextResponse.json(result, { status: 201 });
}
