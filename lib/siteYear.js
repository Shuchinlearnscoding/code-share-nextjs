// The calendar year for the footer copyright. Read on the server and passed
// down as a prop, so the client hydrates with the same value even when the
// render straddles New Year. Taiwan time, since that is the site's audience
// and the server clock is usually UTC.
// Kept free of other imports so it runs under plain `node --test`.

export const SITE_TIME_ZONE = 'Asia/Taipei';

export function siteYear(now = new Date(), timeZone = SITE_TIME_ZONE) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(now));
}
