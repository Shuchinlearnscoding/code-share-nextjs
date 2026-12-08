import { notFound } from 'next/navigation';
import { getAdminUser, listAdmins } from '@/lib/adminAuth';
import AdminsClient from './AdminsClient';
import '../admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminAdminsPage() {
  const admin = await getAdminUser();
  if (!admin) {
    notFound();
  }

  const admins = await listAdmins();

  // Round-trip through JSON so Date values reach the client as strings.
  return (
    <AdminsClient
      initialAdmins={JSON.parse(JSON.stringify(admins))}
      currentEmail={admin.email.toLowerCase()}
    />
  );
}
