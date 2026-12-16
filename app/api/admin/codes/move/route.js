import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminUser } from '@/lib/adminAuth';
import { moveCode } from '@/lib/brandServer';
import { CODE_MOVE_ERRORS } from '@/lib/codeMove';

export const dynamic = 'force-dynamic';

// One code per request: { codeId, fromPlatformId, targetPlatformId, confirm: true }.
// There is deliberately no batch form.
export async function POST(request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ message: 'Not Found' }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (body?.confirm !== true || Array.isArray(body?.codeId)) {
    const [status, message] = CODE_MOVE_ERRORS.invalid_request;
    return NextResponse.json({ message }, { status });
  }

  const result = await moveCode(body);
  if (result.error) {
    const [status, message] = CODE_MOVE_ERRORS[result.error];
    return NextResponse.json({ message, code: result.error }, { status });
  }

  revalidatePath('/');
  if (result.source?.slug) revalidatePath(`/p/${result.source.slug}`);
  revalidatePath(`/p/${result.target.slug}`);
  revalidatePath('/brand/[brand]', 'page');
  return NextResponse.json(result);
}
