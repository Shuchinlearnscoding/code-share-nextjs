import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminUser } from '@/lib/adminAuth';
import { addCategory, loadCategoryManagement } from '@/lib/categoryAdmin';
import { CATEGORY_ERRORS } from '@/lib/categoryManagement';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  try {
    return NextResponse.json(await loadCategoryManagement());
  } catch (err) {
    console.error('[admin/categories] load failed', err);
    return NextResponse.json({ message: '載入失敗，請確認資料庫設定' }, { status: 500 });
  }
}

export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);

  try {
    const result = await addCategory(body?.name);
    if (result.error) {
      const [status, message] = CATEGORY_ERRORS[result.error];
      return NextResponse.json({ message }, { status });
    }
    // The public category filter reads the database on each request; refresh
    // anything cached anyway.
    revalidatePath('/');
    return NextResponse.json({ category: result.category, ...(await loadCategoryManagement()) });
  } catch (err) {
    console.error('[admin/categories] create failed', err);
    return NextResponse.json({ message: '新增失敗，請稍後再試' }, { status: 500 });
  }
}
