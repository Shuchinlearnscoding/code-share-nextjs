import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { put } from '@vercel/blob';
import { getAdminUser } from '@/lib/adminAuth';
import { getPlatformIconUrl, setPlatformIcon } from '@/lib/platformAdmin';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 1024 * 1024;
// No SVG: a blob-hosted SVG opened directly can run script.
const ALLOWED_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

function refresh(slug) {
  revalidatePath('/');
  revalidatePath('/platforms');
  if (slug) revalidatePath(`/p/${slug}`);
}

export async function POST(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const { id } = await params;
  const platform = await getPlatformIconUrl(id);
  if (!platform) {
    return NextResponse.json({ message: '找不到平台' }, { status: 404 });
  }
  // Imported platforms must carry recorded icon rights before any logo goes up.
  if (platform.imported && !platform.icon_license) {
    return NextResponse.json(
      { message: '這個平台是批次匯入的，尚未記錄圖示授權；請在匯入資料補上 icon 後重新匯入' },
      { status: 400 },
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get('file');

  if (!file || typeof file === 'string') {
    return NextResponse.json({ message: '請選擇圖示檔案' }, { status: 400 });
  }
  const ext = ALLOWED_TYPES.get(file.type);
  if (!ext) {
    return NextResponse.json({ message: '圖示僅支援 PNG、JPEG 或 WebP' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ message: '圖示大小需在 1MB 以內' }, { status: 400 });
  }

  try {
    const blob = await put(`platform-icons/${id}-${randomUUID()}.${ext}`, file, {
      access: 'public',
      addRandomSuffix: false,
    });
    const result = await setPlatformIcon(id, blob.url);
    refresh(platform.slug);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('[admin/platforms/icon] upload failed', err);
    return NextResponse.json({ message: '圖示上傳失敗，請確認 Blob 儲存設定' }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const { id } = await params;
  const platform = await getPlatformIconUrl(id);
  if (!platform) {
    return NextResponse.json({ message: '找不到平台' }, { status: 404 });
  }

  const result = await setPlatformIcon(id, null);
  refresh(platform.slug);
  return NextResponse.json(result);
}
