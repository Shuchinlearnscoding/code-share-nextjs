import { notFound } from 'next/navigation';
import { getAdminUser } from '@/lib/adminAuth';
import { getPromoSql } from '@/lib/promoServer';
import { listAdminPromoCodes } from '@/lib/promoData';
import { listReferralPlatforms } from '@/lib/referralData';
import PromosAdminClient from './PromosAdminClient';
import '../admin.css';
import './promos-admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminPromosPage() {
  const admin = await getAdminUser();
  if (!admin) notFound();

  const [{ promos, schemaMissing }, platforms] = await Promise.all([
    listAdminPromoCodes(getPromoSql()),
    listReferralPlatforms({ includeWanted: true }),
  ]);

  return (
    <PromosAdminClient
      initialPromos={JSON.parse(JSON.stringify(promos))}
      initialSchemaMissing={schemaMissing}
      platforms={platforms.map((p) => ({ id: p.id, name: p.name, slug: p.slug }))}
    />
  );
}
