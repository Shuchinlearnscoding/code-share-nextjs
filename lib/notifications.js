import { neon } from '@neondatabase/serverless';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for notification queries');
  }

  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

/**
 * Notification types the client knows how to render (see
 * translations `notifications.types.*`). The stored row holds only the type
 * and its params, so each reader sees it in their own language.
 */
export const NOTIFICATION_TYPES = [
  'platform_approved',
  'platform_merged',
  'platform_rejected',
  'platform_deactivated',
  'code_suspended',
  'code_format_invalid',
  // An admin moved one of the user's codes to another platform (lib/codeMove.js).
  'code_moved',
];

function publicNotification(row) {
  return {
    id: String(row.id),
    type: row.type,
    params: row.params || {},
    link: row.link || null,
    read: Boolean(row.read_at),
    createdAt: row.created_at,
  };
}

/** One notification per user id; null/duplicate ids are dropped. */
export async function notifyUsers(userIds, { type, params = {}, link = null }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (ids.length === 0) return 0;

  const sql = getSql();
  const rows = await sql`
    insert into user_notifications (user_id, type, params, link)
    select uid, ${type}, ${JSON.stringify(params)}::jsonb, ${link}
    from unnest(${ids}::text[]) as uid
    returning id
  `;
  return rows.length;
}

export async function listUserNotifications(userId, limit = 30) {
  const sql = getSql();
  const [rows, [counts]] = await Promise.all([
    sql`
      select id, type, params, link, read_at, created_at
      from user_notifications
      where user_id = ${userId}
      order by created_at desc
      limit ${limit}
    `,
    sql`
      select count(*)::integer as unread
      from user_notifications
      where user_id = ${userId} and read_at is null
    `,
  ]);

  return {
    notifications: rows.map(publicNotification),
    unreadCount: counts?.unread ?? 0,
  };
}

/** Mark the given ids read, or every unread one when ids is empty. */
export async function markNotificationsRead(userId, ids = []) {
  const sql = getSql();
  const list = (Array.isArray(ids) ? ids : []).map(String).filter((id) => /^\d+$/.test(id));

  if (list.length === 0) {
    await sql`
      update user_notifications set read_at = now()
      where user_id = ${userId} and read_at is null
    `;
    return;
  }

  await sql`
    update user_notifications set read_at = now()
    where user_id = ${userId} and read_at is null and id = any(${list}::bigint[])
  `;
}
