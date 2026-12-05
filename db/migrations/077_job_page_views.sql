-- Migration 077: views of the public job pages (/jobs/<id>/).
--
-- One row per posting per day. Written by record_job_view, which anyone may
-- call, including signed-out visitors from search: that is the traffic this
-- exists to measure.
--
-- WRITE-ONLY FROM THE BROWSER, ON PURPOSE. Unlike blog_post_views there is no
-- public read function: per-job counts are internal numbers and are never
-- shown on the site. RLS is on with no policies, so anon and authenticated
-- cannot select the table; read it with the service role (SQL editor / MCP).
--
-- The count is approximate: the page dedupes per browser per job per 24h in
-- localStorage and skips obvious bots, so it will not match an analytics
-- product's "visitors".
--
-- No foreign key to job_postings: that table is large and churned by the
-- scan/cleanup jobs, and an FK would make them take locks here. The function
-- checks the id exists instead, so made-up ids are never stored.
--
-- Apply in the Supabase SQL editor for the live project (eiumlptnsmowvkxucprl),
-- the same as the other migrations in this folder.

create table if not exists public.job_page_views (
  posting_id  uuid not null,
  day         date not null default (now() at time zone 'utc')::date,
  view_count  integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (posting_id, day)
);

create index if not exists job_page_views_day_idx on public.job_page_views (day);

alter table public.job_page_views enable row level security;

-- Count one view of a posting today (UTC). Returns nothing: the caller has no
-- business knowing the total. An id that is not a posting is ignored.
create or replace function public.record_job_view(p_posting_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_posting_id is null
     or not exists (select 1 from public.job_postings where id = p_posting_id) then
    return;
  end if;

  insert into public.job_page_views (posting_id, day, view_count, updated_at)
  values (p_posting_id, (now() at time zone 'utc')::date, 1, now())
  on conflict (posting_id, day) do update
    set view_count = public.job_page_views.view_count + 1,
        updated_at = now();
end;
$$;

revoke all on function public.record_job_view(uuid) from public;
grant execute on function public.record_job_view(uuid) to anon, authenticated;

-- Reading the counts (service role only), e.g. the most viewed this week:
--
--   select v.posting_id, p.title, p.company, sum(v.view_count) as views
--   from public.job_page_views v
--   join public.job_postings p on p.id = v.posting_id
--   where v.day >= current_date - 7
--   group by 1, 2, 3
--   order by views desc
--   limit 50;
