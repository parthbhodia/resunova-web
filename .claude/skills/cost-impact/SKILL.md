---
name: cost-impact
description: Estimate and guard what a data fetch costs before it ships. Use EVERY time you add or change an API endpoint, a Supabase/SQL query, a fetch in a page or server component, a sitemap, a revalidate/cache setting, a cron or worker, or an LLM or other paid API call, in either Resunova repo. Also use when a fallback path calls a different endpoint, when a list or page size grows, or when the user asks about bills, egress, Railway or Vercel usage. Covers who calls it and how often (crawlers included), bytes per call, Next's 2 MB cache limit, query plans on production, fan-out, and the guard tests to add.
---

# Cost impact: what does this fetch cost per day?

## Why this exists

For a week every public job page (`/jobs/<id>`) downloaded the API's full list of
postings (`/api/seo/jobs?max_postings=5000`, about 5 MB) to fill a side card.
Next will not cache a response over 2 MB, so it was fetched again on every
render, and crawlers walked the ~20,000 job URLs in the sitemap about twice a
second. Result: about 823 GB of Railway egress in seven days ($41 of a $48 bill),
and the Vercel project paused. Every unit test passed. Nobody had asked "how
often is this called, and how big is the answer?"

That question is now part of writing the code, not something found on the bill.

## Start from the map, not a search

`docs/API_ENDPOINTS.md` in resunova-api lists every route, its access gate, the
web files that call it, and, for the hot paths, how often each is called, how
big the answer is and how it is cached. Look the endpoint up there first. Update
it in the same PR that adds, removes or re-points a caller: a new hot path gets
a row in the hand-written section, and the generated table is refreshed with

    PYTHONPATH=.:linkedin_agent python scripts/api_endpoint_map.py --web ../resunova-web

A test in resunova-api fails when a route is missing from that table.

## The checklist (do all of it, in order)

### 1. Who calls it, and how often?

Write down the caller and a realistic call rate for each path that reaches the
new or changed code:

| Caller | Rate to assume |
|---|---|
| A page rendered per posting (`/jobs/[id]`) | crawlers: ~2 renders/s around the clock, times how often `revalidate` lets a page rebuild |
| A page with `dynamic = "force-dynamic"` (`/jobs/`) | every request, crawlers included |
| The sitemap | each fetch by a search engine; at most once per revalidate window |
| A signed-in user action | per click; check whether it fires on mount, on every keystroke, or in a loop |
| A cron / GitHub workflow / desktop worker | runs per day times rows per run |
| A fallback path (404 → heavier endpoint) | as often as the primary, the day the primary breaks |

A page rendered per posting multiplies everything by ~20,000 pages. Treat any
fetch there as hot.

### 2. How big is one answer?

Measure, do not guess: build the response with production-like rows at the
LARGEST parameters the caller sends (max page size, widest date window, the
biggest employer) and count bytes. Then:

    bytes per call x calls per day = bytes per day
    Railway egress is about $0.05 per GB (measured: $41.27 for ~823 GB)

Write the result in the PR body as one line, for example
"~2 KB x ~170k renders/day = ~0.3 GB/day = ~$0.02/day".

Red flags:
- Selecting `jd_text`, `requirement_concepts`, `embedding*`, or `*` when the caller
  shows a title.
- A list endpoint whose cap is in the thousands, called from a page.
- Any answer over 2 MB read during a server render: Next's data cache refuses it,
  so it is downloaded on EVERY render. (The 5 MB full list, `/api/seo/jobs`, is
  retired for that reason; do not bring back an endpoint shaped like it.)

### 3. Is it cached, and does the cache actually hold?

- Next `fetch(..., { next: { revalidate } })` caches only responses up to 2 MB.
- `revalidate` on a page decides how often crawlers can make it rebuild.
- API in-process caches (`_similar_cache`, `_cache_hit` in routes/seo.py) must
  expire and must be bounded in size.
- An empty or error answer: decide whether caching it is right.

### 4. What does the query cost in the database?

Run the query on production, read-only, with the worst-case parameters:

    explain (analyze, buffers) select ... ;   -- via the Supabase MCP tool

- Which index does it use? A sequential scan of `job_postings` (400k+ rows) is a
  bug on any request path.
- Note the time for the largest case (the biggest company, the widest window)
  and the smallest.
- PostgREST returns at most 1,000 rows per request: a larger `.limit()` is
  silently ignored, so page with `.range()`.
- Never put an unbounded list of ids in an `.in_()` filter: it goes in the URL.

### 5. Fan-out

Count requests per render or per action. A loop that fetches per item (N+1), a
component that fetches on every re-render, or a page that calls three endpoints
each doing two queries all multiply the numbers above.

### 6. Paid calls

An LLM, embedding, email or other paid API call: cost per call x calls per day,
and whether it is logged to `usage_events` with a tool name. A call on a public
path needs a rate limit or a cache.

## Guards to add with the change

- **Web, a page that calls the API while rendering:** add it to `routes()` in
  `scripts/request-budget.mjs` with a byte and request budget, and add any new
  endpoint to `apiAnswer()` at the size production gives. CI's Build job fails
  until you do. Run it locally:

      NEXT_PUBLIC_API_URL=http://127.0.0.1:8799 npm run build
      node scripts/request-budget.mjs

- **Web, a page that must never read something heavy:** a page test that asserts
  the heavy fetcher is not called (see the `never downloads the full list of
  postings` test in `components/__tests__/publicJobPage.test.tsx`).
- **API, a new or changed endpoint:** a test that pins the selected columns (no
  `jd_text` unless the caller shows it), the row limit, and the response size for
  the largest parameters (see `resume_gui/tests/test_seo_more_at_company.py`).

## After it deploys

Within the first hour, check the real rate and size:

    mcp__Railway__http-requests  projectId=632189bf-17bb-4fef-9e18-25170f94d4ce
                                 serviceId=4e2036c4-9fd1-4362-9eca-ebe24a3411a0
                                 path=<the endpoint>  hoursBack=1

If requests per minute or bytes per request are far above the estimate, say so
before anything else.

## Where to write it down

- The estimate goes in the PR body (step 2's one line, plus the query time).
- The endpoint's row in resunova-api `docs/API_ENDPOINTS.md` (hot paths: caller, size, cache).
- A new rule goes in the CLAUDE.md "Validators + invariants" list, and the change
  in its "Recent changes" log.
