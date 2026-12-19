import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { getCampaignSql } from '@/lib/campaignServer';
import { saveCampaign } from '@/lib/campaignData';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const result = await saveCampaign(getCampaignSql(), body, id);
  if (result.error) return NextResponse.json({ message: result.error }, { status: 400 });
  return NextResponse.json(result);
}
