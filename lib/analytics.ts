/**
 * The one place anything in this app talks to GA4.
 *
 * WHY A SEAM AND NOT `window.gtag(...)` AT EACH CALL SITE
 * ------------------------------------------------------
 * Before this file the tree contained exactly one GA call — `gtag('config')`
 * in app/layout.tsx — so every event GA4 reported was one of its own
 * automatic ones (page_view, session_start, first_visit, scroll). Key events
 * read 0 because nothing had ever been declared. The temptation when fixing
 * that is to sprinkle `window.gtag('event', ...)` wherever a button lives,
 * which gives you a typo'd event name that silently never appears in a report
 * and no single place to read what the product actually measures.
 *
 * So: one typed function, one union of event names, and a rule that a new
 * event is a one-line addition here before it is a call site anywhere.
 *
 * ⚠️ ANALYTICS MUST NEVER BREAK A USER FLOW. Every export swallows its own
 * errors. An ad blocker, a privacy extension, a prerender pass with no
 * `window`, a CSP that drops googletagmanager — all of those are normal and
 * none of them may throw inside a résumé scan or a PDF download.
 */

/**
 * Every event this product reports. GA4 treats `sign_up` and `login` as
 * recommended names (they get first-class reporting), so those two keep
 * Google's spelling rather than a house one.
 *
 * ⚠️ `scan_completed` means A REPORT CAME BACK. A refusal — out of
 * allowance, needs an account — is NOT a completion and gets its own name.
 * Counting a 429 as a completed scan would make the funnel read as healthy at
 * exactly the point where users are being turned away, which is the one thing
 * this instrumentation exists to detect.
 */
export type AnalyticsEventName =
  | "sign_up"
  | "login"
  | "scan_started"
  | "scan_completed"
  | "scan_blocked"
  | "tailor_started"
  | "download"
  | "app_view"
  // The blog's reader prompt. Each carries `post` and `variant`, so a result can
  // be read per post and per offer instead of guessed.
  | "blog_prompt_shown"
  | "blog_prompt_dismissed"
  | "blog_prompt_submitted"
  | "blog_prompt_clicked"
  // Job alerts (the daily jobs email). Each carries `place`: "feed", "empty"
  // or "sidebar", so we can see which ask actually turns people on.
  | "job_alert_ask_shown"
  | "job_alert_ask_dismissed"
  | "job_alert_enabled"
  | "job_alert_disabled"
  // The Apply link on a job. `apply_click` is a click that leaves for the
  // employer's site. A signed-out visitor first sees a popup offering a résumé
  // check: `apply_prompt_shown` when it opens, `apply_prompt_accepted` when they
  // take the check instead (choosing "Continue to application" is an
  // `apply_click`). All carry `place` and `posting_id`. None says the person
  // finished applying: we never see the employer's form.
  | "apply_click"
  | "apply_prompt_shown"
  | "apply_prompt_accepted"
  // Résumé templates. `template_select` is a click that opens the builder with
  // a template applied (`template`, `place`, `position`); `template_filter` is
  // a change of the /templates/ layout filter (`filter`). Visits to the page
  // need no event: GA4's own page_view on /templates/ counts them. Downloads
  // are the shared `download` event, whose `surface` and `template` say where
  // the PDF came from and which template it wore.
  | "template_select"
  | "template_filter";

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

/**
 * Where an Apply link sits. `job_page` is the public /jobs/<id>/ page that
 * search sends people to, which has no account behind it at all.
 */
export type ApplyPlace = "job_detail" | "feed" | "home" | "job_page";

/** Where a template was picked: the /templates/ gallery, the Home shelf, or
 *  the Template Builder's first-run picker. */
export type TemplatePlace = "gallery" | "home" | "builder_first_run";

/**
 * Which screen a PDF download came from. Required by the export hook, so a new
 * download button cannot ship without saying what it is: before this every
 * download reported the same `kind` and the screens could not be told apart.
 */
export type DownloadSurface =
  | "analyze"
  | "tailor"
  | "template_builder"
  | "cover_letter"
  | "boost"
  | "resume_example";

type GtagFn = (command: string, ...args: unknown[]) => void;

function gtag(): GtagFn | null {
  if (typeof window === "undefined") return null;
  const fn = (window as unknown as { gtag?: unknown }).gtag;
  return typeof fn === "function" ? (fn as GtagFn) : null;
}

/** True when GA is actually loaded. Exported so tests can assert the no-op path. */
export function analyticsReady(): boolean {
  return gtag() !== null;
}

/**
 * Report one event. Params with `undefined` values are dropped rather than
 * sent as the string "undefined", which is what GA4 would otherwise display
 * as a legitimate dimension value.
 */
export function trackEvent(name: AnalyticsEventName, params?: AnalyticsParams): void {
  // Before the GA check on purpose: a visitor whose ad blocker drops GA is
  // still counted in our own table (lib/funnelEvents.ts decides what is kept).
  mirrorToOwnTable(name, params);
  try {
    const g = gtag();
    if (!g) return;
    let payload: AnalyticsParams | undefined;
    if (params) {
      payload = {};
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined) payload[k] = v;
      }
    }
    g("event", name, payload);
  } catch {
    /* analytics is never load-bearing */
  }
}

function mirrorToOwnTable(name: AnalyticsEventName, params?: AnalyticsParams): void {
  if (typeof window === "undefined") return;
  try {
    // Lazy, so a page that reports an event does not load the Supabase client
    // until an event is actually sent.
    void import("./funnelEvents")
      .then((m) => m.mirrorFunnelEvent(name, params))
      .catch(() => {});
  } catch {
    /* analytics is never load-bearing */
  }
}

/**
 * Report an Apply link click, or what a signed-out visitor did with the popup.
 * One function so the parameter names cannot drift between the four places an
 * Apply link lives: a report that splits `posting_id` from `postingId` shows
 * the same job as two rows.
 */
export function trackApply(
  name: "apply_click" | "apply_prompt_shown" | "apply_prompt_accepted",
  place: ApplyPlace,
  job: { id: string; company?: string | null },
): void {
  trackEvent(name, { place, posting_id: job.id, company: job.company ?? undefined });
}

/**
 * Report a template pick, from any of the three places one can be picked.
 * `position` is 1-based, so a report can show whether people take the first
 * card or look further down.
 */
export function trackTemplateSelect(template: string, place: TemplatePlace, position: number): void {
  trackEvent("template_select", { template, place, position });
}
