/**
 * Build-time product flags.
 *
 * JOBS_ENABLED — the in-app Jobs section. The feed ranks postings against
 * requirements read from each posting, and a feed that is not being refreshed
 * is worse than no feed: a candidate who applies to a filled role gets silence,
 * and blames us for it. Set this to `false` whenever the postings cannot be
 * kept fresh.
 *
 * Deliberately a FLAG and not a deletion: every Jobs surface stays built and
 * tested, so switching the section on or off is one boolean rather than a
 * revert of a large removal.
 *
 * Scope is the IN-APP section only. The public SEO routes under `/jobs/*`
 * (including `/jobs/[id]` and `/jobs/sponsors`) are deliberately untouched —
 * they are indexed, and 404-ing indexed URLs is an SEO decision with a much
 * longer tail than a hidden nav item. Raise that separately if the section
 * stays off.
 */
export const JOBS_ENABLED = true;

/**
 * Where the site's own "Jobs" links send a person: the in-app feed, which has
 * search, filters and the match score and is open without an account. The
 * public list at `/jobs/` is for search engines (it stays in the sitemap and
 * links every posting); a person sent there gets titles and nothing to do with
 * them. With the feed switched off, `/?view=jobs` would only show Home, so the
 * public list is the fallback.
 */
export const JOBS_ENTRY_HREF = JOBS_ENABLED ? "/?view=jobs" : "/jobs/";
