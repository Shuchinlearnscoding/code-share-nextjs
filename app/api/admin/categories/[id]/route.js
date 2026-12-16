import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminUser } from '@/lib/adminAuth';
import { changeCategoryName, loadCategoryManagement } from '@/lib/categoryAdmin';
import { CATEGORY_ERRORS } from '@/lib/categoryManagement';

export const dynamic = 'force-dynamic';

// Rename only. There is deliberately no delete, archive or reorder here.
export async function PATCH(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);

  try {
    const result = await changeCategoryName(id, body?.name);
    if (result.error) {
      const [status, message] = CATEGORY_ERRORS[result.error];
      return NextResponse.json({ message }, { status });
    }
    revalidatePath('/');
    return NextResponse.json({ category: result.category, ...(await loadCategoryManagement()) });
  } catch (err) {
    console.error('[admin/categories] rename failed', err);
    return NextResponse.json({ message: '更新失敗，請稍後再試' }, { status: 500 });
  }
}
