import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { getPromoSql } from '@/lib/promoServer';
import { deletePromoCode, savePromoCode, updatePromoStatus } from '@/lib/promoData';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ message: '請求格式不正確' }, { status: 400 });
  }

  // Status-only toggle payload ({ status: 'active' | 'inactive' | 'draft' | 'pending_review' })
  const keys = Object.keys(body);
  const result =
    keys.length === 1 && keys[0] === 'status'
      ? await updatePromoStatus(getPromoSql(), id, body.status, { actorEmail: admin.email })
      : await savePromoCode(getPromoSql(), body, { id, actorEmail: admin.email });

  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json(result);
}

export async function DELETE(_request, { params }) {
  const admin = await getAdminUser();
  if (!admin) return NextResponse.json({ message: 'Not Found' }, { status: 404 });

  const { id } = await params;
  const result = await deletePromoCode(getPromoSql(), id);
  if (result.error) {
    return NextResponse.json({ message: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json(result);
}
