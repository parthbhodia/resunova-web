-- One-off, 2026-12-05: queue the sign-up welcome for recent accounts that
-- never scanned and were created before migration 079's trigger existed.
--
-- Founder approved the backfill in principle ("yes"); the exact recipient
-- list and the final copy need the founder's OK BEFORE this is run. Run it
-- only after migration 079 is applied AND the API that knows the kind is live.
--
-- The same send-time checks apply to these rows as to any other: the drain
-- skips anyone who has scanned by then, has an unconfirmed email, or has
-- accountChanges off, and never sends without the unsubscribe link.
--
-- Staleness: the drain drops a signup_welcome row 2 days after the ROW was
-- queued (notification_outbox.created_at), not after the account was created,
-- so these rows need no exception: they go out within 5 minutes of
-- send_after. Nothing about the 2-day rule changes for trigger-queued rows.
--
-- The window: accounts created in the 14 days before 2026-12-05 16:00 UTC
-- (the founder's "8 of 14" count), so a re-run later does not reach further
-- back. ON CONFLICT DO NOTHING makes a re-run harmless.
--
-- DRY RUN first (lists who would be queued, masked):
--   select regexp_replace(u.email, '^(.).*(@.*)$', '\1***\2') as masked, u.created_at
--     from auth.users u
--    where u.created_at >= timestamptz '2026-11-21 16:00+00'
--      and u.created_at <  timestamptz '2026-12-05 16:00+00'
--      and u.email is not null and u.email <> ''
--      and not coalesce(u.is_anonymous, false)
--      and u.email_confirmed_at is not null
--      and not exists (select 1 from public.resume_analyses r where r.user_id = u.id)
--      and not exists (select 1 from public.notification_outbox o
--                       where o.dedupe_key in ('signup_welcome:' || u.id, 'welcome:' || u.id))
--    order by u.created_at;

insert into public.notification_outbox
  (dedupe_key, kind, channel, recipient_user_id, recipient_email, payload, send_after)
select 'signup_welcome:' || u.id::text, 'signup_welcome', 'email', u.id, null,
       '{"backfill": "2026-12-05"}'::jsonb, now()
  from auth.users u
 where u.created_at >= timestamptz '2026-11-21 16:00+00'
   and u.created_at <  timestamptz '2026-12-05 16:00+00'
   and u.email is not null and u.email <> ''
   and not coalesce(u.is_anonymous, false)
   and u.email_confirmed_at is not null
   and not exists (select 1 from public.resume_analyses r where r.user_id = u.id)
   and not exists (select 1 from public.notification_outbox o
                    where o.dedupe_key in ('signup_welcome:' || u.id, 'welcome:' || u.id))
on conflict (dedupe_key) do nothing;
