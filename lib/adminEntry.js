// Server-only: imported by the capabilities route, never by client components,
// so the public bundle does not name an admin path.
const ADMIN_ENTRY_HREF = '/admin/platforms';

// `admin` is getAdminUser()'s result: a verified admin user, or null.
export function capabilitiesFor(admin) {
  if (!admin?.id) {
    return { userId: null, adminHref: null };
  }
  return { userId: admin.id, adminHref: ADMIN_ENTRY_HREF };
}
