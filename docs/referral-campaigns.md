# Referral campaign rollout

Campaigns belong to existing `referral_platforms` products. This migration
does not create product or taxonomy tables, assign campaigns to old codes, move
historical codes, or decide reward eligibility. A missing reward is allowed;
configured reward text is informational only.

## Ordered rollout

1. Confirm the existing brand migration `db/migrations/2026-12-17-referral-brands.sql`
   has been applied. Campaign product selection reads the existing brand/type
   columns for contributor context.
2. Apply `db/migrations/2026-12-19-referral-campaigns.sql` to the intended
   database before deploying this application version. Run the SQL through the
   project's normal database migration/SQL-console process; no migration
   runner or rollback framework is configured in `package.json`.
3. Verify `referral_campaigns`, `invite_codes.campaign_id`,
   `referral_campaign_contributions`, their indexes and triggers exist. Confirm
   existing `invite_codes.campaign_id` values are all null and existing
   platform/code rows remain unchanged.
4. Deploy the application. Admins can then configure an effective campaign for
   an existing product under `/admin/campaigns`. Each active campaign uses one
   code/URL policy and a per-user contribution cap; only one active campaign
   can be configured per product.

   The existing contributor form and API accept one value at a time, so supported
   campaign policies are `code_only`, `url_only`, and `either`. `either` permits
   either input; there is no `both_required` mode to collapse into it.

The migration is idempotent and contains no data backfill. `db/schema.sql`
includes the same structures for fresh databases. Validate on a disposable
PostgreSQL-compatible database with:

```powershell
node --test tests/referralCampaigns.test.mjs
```

## Rollback and verification

The supported rollback is to roll back the application deployment while
leaving this additive schema in place. Verify the previous application still
serves product pages and lists historical codes, including campaign_id-null
codes. The old submission code does not understand campaign IDs and counts all
product rows against its legacy quota; if campaign submissions already exist,
it may therefore impose the old product limit sooner than before. Pause
submissions during rollback or keep the campaign-aware version deployed until
the old-version submission flow has been verified against the actual data.
Do not drop the campaign table, column, or contribution ledger as a routine
rollback: once admins or contributors have written campaign data, dropping
them would destroy it, and the repository has no data export/restore or
down-migration runner. Do not reassign campaign codes to legacy rows during
rollback. If physical schema removal is required, first take and verify an
independent database backup, export campaign configuration/submissions, and
review a separately prepared data-preserving migration before applying it.
