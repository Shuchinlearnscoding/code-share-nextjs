-- Per-platform input rules, so "六位英數" / "八位純英文" / "一條網址" can be
-- stated per platform and enforced on both sides instead of the old blanket
-- client-side strip to [A-Z0-9].
alter table referral_platforms add column if not exists code_pattern text;
alter table referral_platforms add column if not exists code_example text;
alter table referral_platforms add column if not exists code_hint text;
