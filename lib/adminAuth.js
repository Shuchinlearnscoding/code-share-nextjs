import { neon } from '@neondatabase/serverless';
import { getAuth } from '@/lib/auth';

let sqlClient;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for admin queries');
  }

  sqlClient ??= neon(process.env.DATABASE_URL);
  return sqlClient;
}

function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

async function isAdminEmail(email) {
  try {
    const sql = getSql();
    const rows = await sql`select 1 from admin_emails where email = ${normalizeEmail(email)}`;
    return rows.length > 0;
  } catch (error) {
    // Fail closed: if the list can't be read, nobody is an admin.
    console.error('[adminAuth] failed to read admin_emails', error);
    return false;
  }
}

export async function getAdminUser() {
  const { data: session } = await getAuth().getSession();
  const user = session?.user ?? null;
  // An unverified address proves nothing: anyone could sign up with it.
  if (!user?.email || !user.emailVerified) {
    return null;
  }
  return (await isAdminEmail(user.email)) ? user : null;
}

export async function listAdmins() {
  const sql = getSql();
  return sql`
    select email, added_by as "addedBy", created_at as "createdAt"
    from admin_emails
    order by created_at, email
  `;
}

export async function addAdmin(rawEmail, addedBy) {
  const email = normalizeEmail(rawEmail);
  if (email.length > 254 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) {
    return { error: 'invalid_email' };
  }

  const sql = getSql();
  const rows = await sql`
    insert into admin_emails (email, added_by)
    values (${email}, ${normalizeEmail(addedBy)})
    on conflict (email) do nothing
    returning email
  `;
  return rows.length ? { email } : { error: 'already_admin' };
}

export async function removeAdmin(rawEmail, removedBy) {
  const email = normalizeEmail(rawEmail);
  // Not letting admins remove themselves keeps at least one of them around.
  if (email === normalizeEmail(removedBy)) {
    return { error: 'cannot_remove_self' };
  }

  const sql = getSql();
  const rows = await sql`delete from admin_emails where email = ${email} returning email`;
  return rows.length ? { email } : { error: 'not_found' };
}
