import { neon } from '@neondatabase/serverless';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for user profiles');
  }
  if (!sqlClient) {
    sqlClient = neon(process.env.DATABASE_URL);
  }
  return sqlClient;
}

const GENDERS = ['male', 'female', 'other'];
const PHONE_RE = /^09\d{8}$/;

const TOGGLES = [
  'emailNotification',
  'reportNotification',
  'weeklyReport',
  'marketingEmail',
  'showStats',
];

/**
 * A `date` column comes back as a Date at local midnight, so going through
 * toISOString() would shift the day backwards west of UTC. Read the local
 * parts instead.
 */
function toDateInput(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function toProfile(row) {
  if (!row) return null;
  return {
    nickname: row.nickname || '',
    phone: row.phone || '',
    birthday: toDateInput(row.birthday),
    gender: row.gender || '',
    bio: row.bio || '',
    emailNotification: row.email_notification,
    reportNotification: row.report_notification,
    weeklyReport: row.weekly_report,
    marketingEmail: row.marketing_email,
    showStats: row.show_stats,
  };
}

export function defaultProfile() {
  return {
    nickname: '',
    phone: '',
    birthday: '',
    gender: '',
    bio: '',
    emailNotification: true,
    reportNotification: true,
    weeklyReport: false,
    marketingEmail: false,
    showStats: true,
  };
}

export async function getUserProfile(userId) {
  const sql = getSql();
  const rows = await sql`
    select * from user_profiles where user_id = ${userId}
  `;
  return toProfile(rows[0]) ?? defaultProfile();
}

/**
 * Validates what the member typed, then stores it. Returns
 * { error: 'invalid_<field>' } rather than throwing so the route can map it to
 * a message the form shows next to the field.
 */
export async function saveUserProfile(userId, input) {
  const nickname = String(input?.nickname ?? '').trim();
  if (nickname.length < 2 || nickname.length > 30) {
    return { error: 'invalid_nickname' };
  }

  const phone = String(input?.phone ?? '').trim();
  if (phone && !PHONE_RE.test(phone)) {
    return { error: 'invalid_phone' };
  }

  const birthday = String(input?.birthday ?? '').trim();
  if (birthday && Number.isNaN(Date.parse(birthday))) {
    return { error: 'invalid_birthday' };
  }
  if (birthday && new Date(birthday) > new Date()) {
    return { error: 'invalid_birthday' };
  }

  const gender = String(input?.gender ?? '').trim();
  if (gender && !GENDERS.includes(gender)) {
    return { error: 'invalid_gender' };
  }

  const bio = String(input?.bio ?? '').trim();
  if (bio.length > 500) {
    return { error: 'invalid_bio' };
  }

  const flags = {};
  for (const key of TOGGLES) {
    flags[key] = Boolean(input?.[key]);
  }

  const sql = getSql();
  const rows = await sql`
    insert into user_profiles (
      user_id, nickname, phone, birthday, gender, bio,
      email_notification, report_notification, weekly_report,
      marketing_email, show_stats, updated_at
    )
    values (
      ${userId}, ${nickname}, ${phone || null}, ${birthday || null},
      ${gender || null}, ${bio || null},
      ${flags.emailNotification}, ${flags.reportNotification},
      ${flags.weeklyReport}, ${flags.marketingEmail}, ${flags.showStats},
      now()
    )
    on conflict (user_id) do update set
      nickname = excluded.nickname,
      phone = excluded.phone,
      birthday = excluded.birthday,
      gender = excluded.gender,
      bio = excluded.bio,
      email_notification = excluded.email_notification,
      report_notification = excluded.report_notification,
      weekly_report = excluded.weekly_report,
      marketing_email = excluded.marketing_email,
      show_stats = excluded.show_stats,
      updated_at = now()
    returning *
  `;

  return { profile: toProfile(rows[0]) };
}

/**
 * Records a deletion request for an admin to act on. Returns
 * { alreadyPending: true } when one is already open, so the page can say so
 * instead of filing a second one.
 */
export async function requestAccountDeletion(userId, email) {
  const sql = getSql();
  const rows = await sql`
    insert into account_deletion_requests (user_id, email)
    values (${userId}, ${email || null})
    on conflict (user_id) where status = 'pending'
    do nothing
    returning id, requested_at
  `;

  if (!rows[0]) {
    return { alreadyPending: true };
  }
  return { request: { id: rows[0].id, requestedAt: rows[0].requested_at } };
}
