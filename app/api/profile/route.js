import { NextResponse } from 'next/server';
import { getAuth } from '@/lib/auth';
import { getUserProfile, saveUserProfile } from '@/lib/userProfile';

export const dynamic = 'force-dynamic';

const MESSAGES = {
  invalid_nickname: '暱稱請填 2 到 30 個字',
  invalid_phone: '手機號碼格式不正確（例：0912345678）',
  invalid_birthday: '生日格式不正確',
  invalid_gender: '性別選項不正確',
  invalid_bio: '個人簡介最多 500 字',
};

async function requireUser() {
  const { data: session } = await getAuth().getSession();
  return session?.user ?? null;
}

export async function GET() {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const profile = await getUserProfile(user.id);
  // The account's own name is the fallback nickname for a member who has never
  // saved the form.
  if (!profile.nickname) {
    profile.nickname = user.name || '';
  }
  return NextResponse.json({ profile, email: user.email ?? '' });
}

export async function PATCH(request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const result = await saveUserProfile(user.id, body ?? {});

  if (result.error) {
    return NextResponse.json(
      { code: result.error, message: MESSAGES[result.error] || '資料格式不正確' },
      { status: 400 },
    );
  }

  return NextResponse.json({ profile: result.profile });
}
