-- Migration 075: tell a person when someone at a company they asked about
-- opens a referral desk.
--
-- On the referral directory, a search that finds no open desk offers "Tell me
-- when someone at <company> can refer me". That writes one row here. When a
-- desk opens at that company (a new desk with open_to_refer, an existing one
-- switched back on, or one moved to that company), the trigger below queues
-- ONE email per watch in notification_outbox (kind 'referral_desk_open') and
-- stamps the watch notified_at, so a watch fires once. The existing drain
-- (066/067, then resunova-api services/notification_outbox.py) sends it and
-- re-checks at send time that the desk is still open.
--
-- Matching: company_slug is what the web makes with slugifyPart() (a-z, 0-9,
-- hyphens, at most 40 characters), the same function that sets
-- company_referrers.company_slug. A desk matches a watch when its slug equals
-- the watch's, or starts with it followed by a hyphen, so a watch for "stripe"
-- is told about a desk at "Stripe, Inc." (stripe-inc). A watch never matches
-- the watcher's own desk.
--
-- Privacy: a person sees, adds and removes only their own watches (RLS). No
-- one can update a watch; notified_at is written by the trigger, which runs as
-- its owner. The email goes to the account's own address, resolved by the
-- drain from auth.users, never copied here.
--
-- Cost: one indexed lookup on company_referrers writes that open a desk (4
-- desks in production on 2026-12-01). At most 50 watches per person.
--
-- APPLY: Supabase SQL Editor. Transaction-safe; safe to re-run.

create table if not exists public.referral_desk_watches (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid()
                            references auth.users (id) on delete cascade,
  company_slug            text not null
                            check (company_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
                                   and length(company_slug) <= 40),
  company                 text not null default ''
                            check (length(company) <= 120),
  created_at              timestamptz not null default now(),
  notified_at             timestamptz,
  notified_referrer_slug  text,
  unique (user_id, company_slug)
);

create index if not exists referral_desk_watches_open_idx
  on public.referral_desk_watches (company_slug)
  where notified_at is null;

alter table public.referral_desk_watches enable row level security;

drop policy if exists "users read own desk watches" on public.referral_desk_watches;
create policy "users read own desk watches" on public.referral_desk_watches
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "users add own desk watches" on public.referral_desk_watches;
create policy "users add own desk watches" on public.referral_desk_watches
  for insert to authenticated
  with check (user_id = auth.uid() and notified_at is null and notified_referrer_slug is null);

drop policy if exists "users remove own desk watches" on public.referral_desk_watches;
create policy "users remove own desk watches" on public.referral_desk_watches
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.referral_desk_watches from anon, authenticated;
grant select, insert, delete on public.referral_desk_watches to authenticated;

-- At most 50 watches per person.
create or replace function public.referral_desk_watch_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.referral_desk_watches where user_id = new.user_id) >= 50 then
    raise exception 'You can follow at most 50 companies.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.referral_desk_watch_cap() from public, anon, authenticated;

drop trigger if exists referral_desk_watches_cap on public.referral_desk_watches;
create trigger referral_desk_watches_cap
  before insert on public.referral_desk_watches
  for each row execute function public.referral_desk_watch_cap();

-- The outbox may now carry the alert.
alter table public.notification_outbox
  drop constraint if exists notification_outbox_kind_check;

alter table public.notification_outbox
  add constraint notification_outbox_kind_check
  check (kind in ('referral_ask', 'referral_status', 'job_digest', 'referral_desk_open'));

-- When a desk opens, tell everyone watching that company, once.
create or replace function public.queue_referral_desk_alerts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queued integer := 0;
begin
  if new.open_to_refer is not true or coalesce(new.company_slug, '') = '' then
    return new;
  end if;
  -- Already open at the same company: not a new desk for anyone.
  if tg_op = 'UPDATE'
     and old.open_to_refer is true
     and old.company_slug is not distinct from new.company_slug then
    return new;
  end if;

  with matched as (
    update public.referral_desk_watches w
       set notified_at = now(),
           notified_referrer_slug = new.slug
     where w.notified_at is null
       and w.user_id <> new.user_id
       and (new.company_slug = w.company_slug
            or left(new.company_slug, length(w.company_slug) + 1) = w.company_slug || '-')
    returning w.id, w.user_id, w.company
  )
  insert into public.notification_outbox
    (dedupe_key, kind, recipient_user_id, recipient_email, payload)
  select
    'desk_open:' || m.id::text,
    'referral_desk_open',
    m.user_id,
    null,                                   -- the drain resolves it from auth.users
    jsonb_build_object(
      'referrer_id',    new.id,
      'referrer_slug',  coalesce(new.slug, ''),
      'referrer_name',  coalesce(new.display_name, ''),
      'referrer_title', coalesce(new.title, ''),
      'company',        coalesce(nullif(btrim(new.company), ''), m.company, ''),
      'company_slug',   new.company_slug
    )
  from matched m
  on conflict (dedupe_key) do nothing;

  get diagnostics v_queued = row_count;
  if v_queued > 0 then
    perform public.ping_notification_drain();
  end if;
  return new;
end;
$$;

revoke all on function public.queue_referral_desk_alerts() from public, anon, authenticated;

drop trigger if exists company_referrers_desk_alerts on public.company_referrers;
create trigger company_referrers_desk_alerts
  after insert or update of open_to_refer, company_slug on public.company_referrers
  for each row execute function public.queue_referral_desk_alerts();

-- Verify:
--   select pg_get_constraintdef(oid) from pg_constraint
--    where conname = 'notification_outbox_kind_check';
--   select has_table_privilege('anon', 'public.referral_desk_watches', 'select');   -- false
--   select count(*), count(notified_at) from public.referral_desk_watches;
