-- Migration 076: an outbox row can wait, and the welcome email uses it.
--
-- The welcome email used to go out the moment a person's first scan was saved,
-- so it always described that first scan, even when they fixed their résumé
-- minutes later. It now waits about an hour in this outbox (send_after) and is
-- built at send time from their latest saved scan (resunova-api
-- services/welcome_email.py::send_latest).
--
-- What changes:
--   * notification_outbox.send_after: a row is not claimed before this time.
--     NULL means "as soon as possible", which is every existing kind.
--   * the kind CHECK accepts 'welcome'.
--   * claim_notification_batch skips rows whose send_after is in the future.
--     Everything else in it is unchanged (lease, attempts, SKIP LOCKED).
--
-- A future row is picked up by the existing pg_cron sweep (every 5 minutes,
-- migration 067), so a welcome goes out within 5 minutes of its send_after.
-- The API writes the row with dedupe_key 'welcome:<user id>', so an account
-- gets at most one welcome, ever.
--
-- Deploy order does not matter: until this is applied the API's insert is
-- refused by the CHECK and it sends the welcome at once, as before.
--
-- APPLY: Supabase SQL Editor. Transaction-safe; safe to re-run.

alter table public.notification_outbox
  add column if not exists send_after timestamptz;

alter table public.notification_outbox
  drop constraint if exists notification_outbox_kind_check;

alter table public.notification_outbox
  add constraint notification_outbox_kind_check
  check (kind in ('referral_ask', 'referral_status', 'job_digest', 'referral_desk_open', 'welcome'));

create or replace function public.claim_notification_batch(p_limit integer default 20)
returns setof public.notification_outbox
language sql
security definer
set search_path to 'public'
as $function$
  update public.notification_outbox o
     set status = 'pending', claimed_at = now(), attempts = o.attempts + 1
   where o.id in (
     select id from public.notification_outbox
      where status = 'pending'
        and (claimed_at is null or claimed_at < now() - interval '15 minutes')
        and (send_after is null or send_after <= now())
        and attempts < 5
      order by created_at
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      for update skip locked
   )
  returning o.*;
$function$;

-- Verify:
--   select pg_get_constraintdef(oid) from pg_constraint
--    where conname = 'notification_outbox_kind_check';
--   select count(*) from public.notification_outbox where send_after > now();
