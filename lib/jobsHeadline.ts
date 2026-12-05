/**
 * The headline job count, a fixed marketing figure shared by the homepage, the
 * public /jobs/ page and the blog's own copy (founder, 2026-12-05: "Change to
 * 1M+ ... just add it for growth", then "instead of having more api and
 * slowing the site please keep 1M+ on homepage too").
 *
 * It is a constant on purpose: the homepage must not call the API to say how
 * many jobs there are. The live counts, each with its window and date, live
 * in the /jobs/ summary sections. No imports here, so any client component can
 * use it without pulling in a fetcher.
 */
export const JOBS_HEADLINE_COUNT = "1M+";
