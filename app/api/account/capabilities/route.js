import { NextResponse } from 'next/server';
import { getAdminUser } from '@/lib/adminAuth';
import { capabilitiesFor } from '@/lib/adminEntry';

export const dynamic = 'force-dynamic';

// Per-account answer: never cached by the browser, a CDN or a shared proxy.
const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

// Tells the header which extra links the signed-in account gets. Only a hint:
// every admin page and API still runs its own getAdminUser() check.
export async function GET(request) {
  let admin = null;
  // Browsers mark cross-site requests; only answer the site's own pages.
  const site = request.headers.get('sec-fetch-site');
  if (!site || site === 'same-origin') {
    try {
      admin = await getAdminUser();
    } catch (error) {
      // Fail closed: an auth outage just means no admin link.
      console.error('[account/capabilities] session check failed', error);
    }
  }

  return NextResponse.json(capabilitiesFor(admin), { headers: HEADERS });
}
