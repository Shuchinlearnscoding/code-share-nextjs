import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { previewCatalogImport, runCatalogImport } from '@/lib/platformAdmin';

export const dynamic = 'force-dynamic';

// Imported platforms are pending, so no public page changes: nothing to revalidate.
export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);

  let result;
  switch (body?.action) {
    case 'preview':
      result = await previewCatalogImport(body.entries);
      break;
    case 'import':
      result = await runCatalogImport(body.entries, body.batchLabel, admin.email.toLowerCase());
      break;
    default:
      return NextResponse.json({ message: '未知的操作' }, { status: 400 });
  }

  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}
