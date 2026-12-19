# SEO Admin Dashboard Metrics

The `/admin` dashboard shows only metrics backed by existing repository data or database tables.

| Metric | Definition and source | Not included |
| --- | --- | --- |
| Available invite codes | `invite_codes.status = 'active'`, not exhausted, not expired, and not assigned to a closed or ineffective referral campaign. | Confirmed redemptions |
| Signed-in referral interactions | Count of distinct `(invite_code_id, actor_user_id)` rows for signed-in non-owner visitors who copied or opened a code. Source: `invite_code_unique_users`; only interaction is recorded. | Anonymous visits, retries, and verified sign-ups |
| Public platforms | Referral platforms with status `active` or `wanted`. | Third-party listing or search data |
| Active campaigns | Effective `referral_campaigns` rows whose status and date window are active. | Budget or external conversion data |
| Reports | Sum of `invite_codes.report_count`; a reported-code count uses the `reported` status. Source: `invite_code_reports` and the code report counter. | Spam or external abuse reports not stored in this database |
| Indexable SEO pages | 2 static public URLs plus platform URLs and brand URLs allowed by the shared sitemap/index policy. | Google indexed pages, impressions, rankings, or actual crawls |

## Metrics intentionally left pending

- **Website visitors/pageviews:** Google Analytics 4, with approved property access and an agreed session/pageview definition.
- **Organic search impressions/clicks:** Google Search Console, with verified ownership and API access.
- **Actual indexed pages/search ranking:** Google Search Console or another explicitly approved search data source.

These are displayed as pending cards and do not contain estimated values.
