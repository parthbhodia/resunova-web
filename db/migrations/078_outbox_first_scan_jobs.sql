-- Migration 078: the outbox accepts 'first_scan_jobs'.
--
-- After a person's first résumé scan the API queues one email listing open
-- jobs that score 50 or more against their latest saved scan (resunova-api
-- services/matched_jobs_email.py, queued by email_triggers.queue_first_scan_jobs).
-- It waits about a day (send_after, migration 076) and is ranked at send time;
-- when nothing scores 50 or more the drain marks it skipped. The API writes it
-- with dedupe_key 'first_scan_jobs:<user id>', so an account gets it at most
-- once, ever.
--
-- What changes: only the kind CHECK, which gains 'first_scan_jobs'. The claim
-- function, the cron sweep and every existing row are untouched.
--
-- Deploy order does not matter: until this is applied the API's insert is
-- refused by the CHECK, logged, and nothing is sent (no send-now fallback).
--
-- APPLY: Supabase SQL Editor. Transaction-safe; safe to re-run.

alter table public.notification_outbox
  drop constraint if exists notification_outbox_kind_check;

alter table public.notification_outbox
  add constraint notification_outbox_kind_check
  check (kind in ('referral_ask', 'referral_status', 'job_digest', 'referral_desk_open',
                  'welcome', 'first_scan_jobs'));

-- Verify:
--   select pg_get_constraintdef(oid) from pg_constraint
--    where conname = 'notification_outbox_kind_check';
