import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminUser } from '@/lib/adminAuth';
import {
  approvePlatform,
  mergePlatform,
  rejectPlatform,
  savePlatform,
  setPlatformLive,
} from '@/lib/platformAdmin';

export const dynamic = 'force-dynamic';

// Public pages are cached for 5 minutes; a review decision should show now.
function refreshPublicPages(slug) {
  revalidatePath('/');
  if (slug) revalidatePath(`/p/${slug}`);
  // Brand pages list platforms by name, type and live code count.
  revalidatePath('/brand/[brand]', 'page');
}

export async function PATCH(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const adminEmail = admin.email.toLowerCase();

  let result;
  switch (body?.action) {
    case 'save':
      result = await savePlatform(id, body.fields || {}, adminEmail);
      break;
    case 'approve':
      result = await approvePlatform(id, body.fields || {}, adminEmail);
      break;
    case 'reject':
      result = await rejectPlatform(id, body.reason, adminEmail);
      break;
    case 'merge':
      result = await mergePlatform(id, String(body.targetId || ''), adminEmail);
      break;
    case 'deactivate':
      result = await setPlatformLive(id, false, adminEmail);
      break;
    case 'activate':
      result = await setPlatformLive(id, true, adminEmail);
      break;
    default:
      return NextResponse.json({ message: '未知的操作' }, { status: 400 });
  }

  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: 400 });
  }

  refreshPublicPages(result.slug || result.platform?.slug);
  return NextResponse.json(result);
}
