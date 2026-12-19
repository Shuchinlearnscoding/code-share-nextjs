import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getAdminUser } from '@/lib/adminAuth';
import { getCampaignSql } from '@/lib/campaignServer';
import { listAdminCampaigns } from '@/lib/campaignData';
import { listReferralPlatforms } from '@/lib/referralData';
import CampaignsAdminClient from './CampaignsAdminClient';
import '../admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminCampaignsPage() {
  const admin = await getAdminUser();
  if (!admin) notFound();

  const [campaigns, products] = await Promise.all([
    listAdminCampaigns(getCampaignSql()),
    listReferralPlatforms({ includeWanted: true }),
  ]);
  return (
    <CampaignsAdminClient
      initialCampaigns={JSON.parse(JSON.stringify(campaigns))}
      products={products}
    />
  );
}
