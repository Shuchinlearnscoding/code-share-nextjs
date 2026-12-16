import { notFound } from 'next/navigation';
import { getAdminUser } from '@/lib/adminAuth';
import { listAdminPlatforms } from '@/lib/platformAdmin';
import { listReferralCategories } from '@/lib/referralData';
import { loadBrandOptions } from '@/lib/brandServer';
import PlatformsAdminClient from './PlatformsAdminClient';
import '../admin.css';
import './platforms-admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminPlatformsPage() {
  const admin = await getAdminUser();
  if (!admin) {
    notFound();
  }

  const [platforms, categories, brandOptions] = await Promise.all([
    listAdminPlatforms(),
    listReferralCategories(),
    loadBrandOptions(),
  ]);

  // Round-trip through JSON so Date values reach the client as strings.
  return (
    <PlatformsAdminClient
      initialPlatforms={JSON.parse(JSON.stringify(platforms))}
      categories={categories}
      brandOptions={brandOptions}
    />
  );
}
