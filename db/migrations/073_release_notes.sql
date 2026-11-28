-- Migration 073: release notes ("What's new"), one per website upgrade, and
-- which ones each signed-in user has read.
--
-- HOW THIS DIFFERS FROM ANNOUNCEMENTS (migration 072):
--   * An announcement is a one-line nudge with a time window. It ends, and
--     dismissing it is a client-side flag in user_profiles.dismissed_notices.
--   * A release note is a permanent, versioned entry in the product's history:
--     a title, a summary and a list of items tagged new / improved / fixed.
--     It never ends. Read state is a row per (user, note) that the server writes.
--
-- WHO CAN DO WHAT (same shape as 072, on purpose):
--   * READ notes  — any signed-in user, only rows whose published_at has
--                   passed. A draft (published_at is null) or a note scheduled
--                   for later is invisible to them. Admins preview drafts
--                   through resunova-api, never through RLS.
--   * READ reads  — a signed-in user sees only their own rows.
--   * WRITE       — nobody through the Supabase client. There is deliberately
--                   NO insert/update/delete policy and no write privilege for
--                   `authenticated` on either table. resunova-api writes with
--                   the service role: admins create and publish notes
--                   (/api/admin/release-notes), and users mark notes read
--                   (/api/release-notes/read), which checks the note is
--                   published before inserting.
--   * anon        — nothing. A public /changelog page would need its own
--                   policy; add it then, not now.
--
-- `audience` is TARGETING, NOT ACCESS CONTROL. user_profiles has no plan
-- column RLS could check, so the API filters by audience and the policy does
-- not. Any signed-in user can read every published note through the Supabase
-- client, so never put anything in a note that only some users may see.
--
-- ⚠️ href IS AN IN-APP PATH ONLY: this is the fourth copy of the rule in
-- 072 (database CHECK, resunova-api services/announcements.py, web
-- lib/announcements.ts). The web app hands it to router.push(), which will
-- navigate off-site for an absolute URL. Change all copies together.
-- image_url is an in-app path or a file in this project's Supabase Storage
-- public bucket, so a note cannot load a third-party image (a tracking pixel)
-- for every reader.
--
-- Unpublishing sets published_at back to null; nothing is deleted, so read
-- rows survive a fix-and-republish. Deleting a note cascades to its reads.
-- updated_at has no trigger: resunova-api, the only writer, sets it on edit.
--
-- APPLY: Supabase SQL Editor → New query. Transaction-safe; safe to re-run.

-- items: [{"kind": "new" | "improved" | "fixed", "text": "..."}], 1–20 entries.
-- A function because a CHECK cannot hold a subquery; IMMUTABLE so it may be
-- used in one. The CASE guards jsonb_array_elements from a non-array value.
create or replace function public.release_note_items_valid(items jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when items is null or jsonb_typeof(items) <> 'array' then false
    when jsonb_array_length(items) not between 1 and 20 then false
    else not exists (
      select 1
      from jsonb_array_elements(items) as e(item)
      where jsonb_typeof(e.item) <> 'object'
         or coalesce(e.item ->> 'kind', '') not in ('new', 'improved', 'fixed')
         or coalesce(jsonb_typeof(e.item -> 'text'), '') <> 'string'
         or char_length(btrim(e.item ->> 'text')) not between 1 and 200
    )
  end
$$;

create table if not exists public.release_notes (
  id            uuid primary key default gen_random_uuid(),
  -- What the upgrade is called: '2026.12.02' or 'job-alerts'. Unique, so a
  -- deploy that tries to create its note twice gets a conflict, not a copy.
  version       text not null,
  title         text not null,
  summary       text not null,
  -- Optional longer text (plain text or light markdown), shown when a note is
  -- expanded in the panel.
  body          text,
  items         jsonb not null,
  image_url     text,
  image_alt     text,
  href          text,
  cta           text,
  audience      text not null default 'all',
  -- A highlighted note also opens the first-visit-after-upgrade prompt; the
  -- rest only light the unread dot. Keep this for upgrades users would notice.
  highlight     boolean not null default false,
  published_at  timestamptz,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint release_notes_version_fmt   check (version ~ '^[a-z0-9][a-z0-9._-]{0,39}$'),
  constraint release_notes_title_len     check (char_length(btrim(title))   between 1 and 80),
  constraint release_notes_summary_len   check (char_length(btrim(summary)) between 1 and 280),
  constraint release_notes_body_len      check (body is null or char_length(body) <= 4000),
  constraint release_notes_items_valid   check (public.release_note_items_valid(items)),
  constraint release_notes_audience      check (audience in ('all', 'free', 'paid')),
  constraint release_notes_cta_len       check (cta is null or char_length(btrim(cta)) between 1 and 24),
  constraint release_notes_cta_needs_href check (cta is null or href is not null),
  constraint release_notes_alt_needs_img check (image_alt is null or image_url is not null),
  constraint release_notes_alt_len       check (image_alt is null or char_length(image_alt) <= 160),

  -- Same rule, same wording as announcements_href_in_app (072).
  constraint release_notes_href_in_app check (
    href is null or (
      href like '/%'
      and href not like '//%'
      and position(E'\\' in href) = 0
      and href !~ '[[:space:]]'
      and href !~ '[[:cntrl:]]'
      and char_length(href) <= 200
    )
  ),

  constraint release_notes_image_src check (
    image_url is null or (
      char_length(image_url) <= 300
      and image_url !~ '[[:space:]]'
      and position(E'\\' in image_url) = 0
      and (
        (image_url like '/%' and image_url not like '//%')
        or image_url like 'https://eiumlptnsmowvkxucprl.supabase.co/storage/v1/object/public/%'
      )
    )
  )
);

create unique index if not exists release_notes_version_key
  on public.release_notes (version);

-- The user-facing list: published notes, newest first.
create index if not exists release_notes_published_idx
  on public.release_notes (published_at desc)
  where published_at is not null;

comment on table public.release_notes is
  'Release notes ("What''s new"), one per website upgrade. Clients may read published rows only; writes go through resunova-api (service role). Schema-of-record: resunova-web db/migrations/073_release_notes.sql';

create table if not exists public.release_note_reads (
  user_id          uuid not null references auth.users (id) on delete cascade,
  release_note_id  uuid not null references public.release_notes (id) on delete cascade,
  read_at          timestamptz not null default now(),
  -- Where it was read: the upgrade prompt, the What's new panel, or "Mark all
  -- read". Lets the admin tab say how many people actually saw a note.
  source           text not null default 'panel',

  primary key (user_id, release_note_id),
  constraint release_note_reads_source check (source in ('prompt', 'panel', 'mark_all'))
);

-- The PK covers per-user lookups; this one serves "how many read note X".
create index if not exists release_note_reads_note_idx
  on public.release_note_reads (release_note_id);

comment on table public.release_note_reads is
  'Which release notes each user has read. A user may read only their own rows; writes go through resunova-api (service role). Schema-of-record: resunova-web db/migrations/073_release_notes.sql';

alter table public.release_notes      enable row level security;
alter table public.release_note_reads enable row level security;

-- Supabase grants table privileges to anon/authenticated by default, so remove
-- them explicitly and hand back only SELECT.
revoke all on public.release_notes      from public, anon, authenticated;
revoke all on public.release_note_reads from public, anon, authenticated;
grant select on public.release_notes      to authenticated;
grant select on public.release_note_reads to authenticated;

drop policy if exists release_notes_read_published on public.release_notes;
create policy release_notes_read_published on public.release_notes
  for select to authenticated
  using (published_at is not null and published_at <= now());

drop policy if exists release_note_reads_read_own on public.release_note_reads;
create policy release_note_reads_read_own on public.release_note_reads
  for select to authenticated
  using (user_id = (select auth.uid()));
