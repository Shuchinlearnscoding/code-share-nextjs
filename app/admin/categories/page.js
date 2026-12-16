import { notFound } from 'next/navigation';
import { getAdminUser } from '@/lib/adminAuth';
import { loadCategoryManagement } from '@/lib/categoryAdmin';
import CategoriesAdminClient from './CategoriesAdminClient';
import '../admin.css';
import './categories-admin.css';

export const dynamic = 'force-dynamic';

export default async function AdminCategoriesPage() {
  const admin = await getAdminUser();
  if (!admin) {
    notFound();
  }

  const { categories, merchants } = await loadCategoryManagement();

  return <CategoriesAdminClient initialCategories={categories} initialMerchants={merchants} />;
}
