-- Migration 079: queue one sign-up welcome per new account.
--
-- The scan welcome (kind 'welcome') is queued by the API from a résumé scan,
-- so an account that signs up and leaves before scanning heard nothing at all
-- (a Google sign-up does not even get a confirmation email). On 2026-12-05,
-- 8 of the 14 accounts created in the previous two weeks were in that state.
--
-- What changes:
--   * the kind CHECK accepts 'signup_welcome'.
--   * queue_signup_welcome(): an AFTER INSERT trigger on auth.users that writes
--     one notification_outbox row, dedupe_key 'signup_welcome:<user id>',
--     send_after = now() + 1 hour. recipient_email stays NULL so the drain
--     reads the account's address at send time.
--
-- WHY A TRIGGER AND NOT A CRON SWEEP: the row is written in the same
-- transaction as the account, so an account cannot exist without its row. A
-- sweep of "accounts created in the last day" misses every account created
-- while the cron was down for longer than its window.
--
-- ⚠️ A trigger on auth.users that raises makes Supabase refuse the sign-up
-- ("Database error saving new user"). So the body catches every error and only
-- raises a WARNING, inserts with ON CONFLICT DO NOTHING, and is SECURITY
-- DEFINER with a fixed search_path (the auth admin role inserting the user has
-- no grant on public.notification_outbox).
--
-- Everything else happens at send time, in the API drain (resunova-api
-- services/notification_outbox.py + services/signup_welcome_email.py): skipped
-- if the person has scanned or has a scan welcome row, if their email is not
-- confirmed, or if notify_prefs.accountChanges is off; dropped if the row is
-- more than 2 days old; never sent without the signed unsubscribe link.
--
-- Accounts that existed before this migration get nothing from it. The
-- one-off backfill for recent never-scanned accounts is a separate, gated
-- script (db/oneoff/2026-12-05_signup_welcome_backfill.sql).
--
-- Deploy order: apply this AFTER the API that knows the kind is live. If it
-- lands first, the drain claims the row, logs "unknown kind" and marks it
-- failed after 5 tries (nothing is sent, nothing breaks).
--
-- APPLY: Supabase SQL Editor. Transaction-safe; safe to re-run.

alter table public.notification_outbox
  drop constraint if exists notification_outbox_kind_check;

alter table public.notification_outbox
  add constraint notification_outbox_kind_check
  check (kind in ('referral_ask', 'referral_status', 'job_digest', 'referral_desk_open',
                  'welcome', 'first_scan_jobs', 'signup_welcome'));

create or replace function public.queue_signup_welcome()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.email is null or new.email = '' or coalesce(new.is_anonymous, false) then
    return new;
  end if;
  begin
    insert into public.notification_outbox
      (dedupe_key, kind, channel, recipient_user_id, recipient_email, payload, send_after)
    values
      ('signup_welcome:' || new.id::text, 'signup_welcome', 'email', new.id, null,
       '{}'::jsonb, now() + interval '1 hour')
    on conflict (dedupe_key) do nothing;
  exception when others then
    -- Never block a sign-up over an email.
    raise warning 'queue_signup_welcome failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$function$;

revoke all on function public.queue_signup_welcome() from public, anon, authenticated;

drop trigger if exists queue_signup_welcome on auth.users;
create trigger queue_signup_welcome
  after insert on auth.users
  for each row execute function public.queue_signup_welcome();

-- Verify:
--   select pg_get_constraintdef(oid) from pg_constraint
--    where conname = 'notification_outbox_kind_check';
--   select tgname from pg_trigger where tgrelid = 'auth.users'::regclass
--      and tgname = 'queue_signup_welcome';
--   select status, count(*) from public.notification_outbox
--    where kind = 'signup_welcome' group by 1;
