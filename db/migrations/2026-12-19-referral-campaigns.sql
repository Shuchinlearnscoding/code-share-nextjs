-- Campaigns are attached to existing products (referral_platforms). No
-- campaign is inferred for historical invite_codes; campaign_id stays null.
create table if not exists referral_campaigns (
  id text primary key,
  product_id text not null references referral_platforms(id) on delete restrict,
  name text not null,
  reward text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'inactive',
  input_policy text not null default 'either',
  max_contributions_per_user integer not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint referral_campaigns_status_check check (status in ('active', 'inactive')),
  constraint referral_campaigns_input_policy_check check (input_policy in ('code_only', 'url_only', 'either')),
  constraint referral_campaigns_contribution_limit_check check (max_contributions_per_user between 1 and 100),
  constraint referral_campaigns_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint referral_campaigns_id_product_uniq unique (id, product_id)
);

create unique index if not exists referral_campaigns_one_active_per_product
  on referral_campaigns(product_id) where status = 'active';
create index if not exists referral_campaigns_product_created_idx
  on referral_campaigns(product_id, created_at desc);

alter table invite_codes add column if not exists campaign_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'invite_codes_campaign_product_fkey'
  ) then
    alter table invite_codes
      add constraint invite_codes_campaign_product_fkey
      foreign key (campaign_id, platform_id)
      references referral_campaigns(id, product_id) on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'invite_codes_campaign_user_check'
  ) then
    alter table invite_codes
      add constraint invite_codes_campaign_user_check
      check (campaign_id is null or user_id is not null);
  end if;
end $$;

-- Keep the existing uniqueness behavior for legacy submissions, while
-- allowing the same owner/product to contribute independently to campaigns.
drop index if exists invite_codes_owner_platform_code_uniq;
create unique index if not exists invite_codes_owner_platform_code_uniq
  on invite_codes(user_id, platform_id, code)
  where user_id is not null and campaign_id is null and code is not null and status <> 'deleted';
create unique index if not exists invite_codes_owner_campaign_code_uniq
  on invite_codes(user_id, campaign_id, code)
  where user_id is not null and campaign_id is not null and code is not null and status <> 'deleted';
create unique index if not exists invite_codes_owner_campaign_url_uniq
  on invite_codes(user_id, campaign_id, referral_url)
  where user_id is not null and campaign_id is not null and referral_url is not null and status <> 'deleted';

create table if not exists referral_campaign_contributions (
  user_id text not null,
  campaign_id text not null references referral_campaigns(id) on delete cascade,
  contribution_count integer not null default 0 check (contribution_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, campaign_id)
);

create or replace function validate_referral_campaign_submission()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    raise exception using errcode = '23514', message = 'campaign assignment is immutable';
  end if;

  if new.campaign_id is not null then
    perform 1
    from referral_campaigns c
    where c.id = new.campaign_id
      and c.product_id = new.platform_id
      and c.status = 'active'
      and (c.starts_at is null or c.starts_at <= now())
      and (c.ends_at is null or c.ends_at > now())
    for share;
    if not found then
      raise exception using errcode = '23514', message = 'campaign is not effective for this product';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_validate_campaign on invite_codes;
create trigger invite_codes_validate_campaign
before insert or update of campaign_id, platform_id on invite_codes
for each row execute function validate_referral_campaign_submission();

create or replace function track_referral_campaign_contribution()
returns trigger
language plpgsql
as $$
declare
  reserved_count integer;
begin
  if new.campaign_id is null or new.user_id is null then
    return new;
  end if;

  insert into referral_campaign_contributions (user_id, campaign_id, contribution_count)
  values (
    new.user_id,
    new.campaign_id,
    1
  )
  on conflict (user_id, campaign_id) do update
    set contribution_count = referral_campaign_contributions.contribution_count + 1,
        updated_at = now()
    where referral_campaign_contributions.contribution_count < (
      select max_contributions_per_user from referral_campaigns where id = new.campaign_id
    )
  returning contribution_count into reserved_count;

  if not found then
    raise exception using
      errcode = '23514',
      message = 'campaign contribution limit reached',
      constraint = 'referral_campaign_contribution_limit';
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_track_campaign_contribution on invite_codes;
create trigger invite_codes_track_campaign_contribution
after insert on invite_codes
for each row execute function track_referral_campaign_contribution();

create or replace function release_referral_campaign_contribution()
returns trigger
language plpgsql
as $$
begin
  if old.campaign_id is not null
    and old.user_id is not null
    and old.status <> 'deleted'
    and new.status = 'deleted' then
    update referral_campaign_contributions
    set contribution_count = greatest(contribution_count - 1, 0), updated_at = now()
    where user_id = old.user_id and campaign_id = old.campaign_id;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_codes_release_campaign_contribution on invite_codes;
create trigger invite_codes_release_campaign_contribution
after update of status on invite_codes
for each row execute function release_referral_campaign_contribution();
