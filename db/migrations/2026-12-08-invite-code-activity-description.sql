-- Per-code activity description. Until now the "活動資訊" textarea in the
-- add-code modal was never sent to the server and there was nowhere to put it:
-- referral_platforms.activity_description is platform-wide, not per code.
alter table invite_codes add column if not exists activity_description text;
