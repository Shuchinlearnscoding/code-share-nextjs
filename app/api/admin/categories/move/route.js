import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminUser } from '@/lib/adminAuth';
import {
  loadCategoryManagement,
  moveMerchantsToCategory,
  previewMerchantMove,
} from '@/lib/categoryAdmin';
import { CATEGORY_ERRORS } from '@/lib/categoryManagement';

export const dynamic = 'force-dynamic';

// mode 'preview' only reads. mode 'move' needs `confirm: true` and re-checks
// every item on the server; nothing the preview said is trusted.
export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const mode = body?.mode;
  if (mode !== 'preview' && mode !== 'move') {
    return NextResponse.json({ message: CATEGORY_ERRORS.invalid_request[1] }, { status: 400 });
  }
  if (mode === 'move' && body.confirm !== true) {
    const [status, message] = CATEGORY_ERRORS.confirm_required;
    return NextResponse.json({ message }, { status });
  }

  try {
    const result = mode === 'preview'
      ? await previewMerchantMove(body)
      : await moveMerchantsToCategory(body);

    if (result.error) {
      const [status, message] = CATEGORY_ERRORS[result.error];
      return NextResponse.json({ message, code: result.error }, { status });
    }

    if (mode === 'preview') {
      return NextResponse.json(result);
    }

    revalidatePath('/');
    return NextResponse.json({ ...result, ...(await loadCategoryManagement()) });
  } catch (err) {
    // The move is one statement, so a failure leaves nothing half-moved.
    console.error('[admin/categories] move failed', err);
    return NextResponse.json({ message: '移動失敗，沒有任何商家被更動，請稍後再試' }, { status: 500 });
  }
}
