export interface Criterion {
  name: string;
  weight: "High" | "Medium" | "Low";
  score: number;         // 1-10
  notes: string;
}

// ── Detailed ratings (new bifurcated schema) ──────────────────────────────

export type GapStatus = "missing" | "resolved_by_user" | "verified_covered";

export interface DetailedRatingItem {
  id?: string;
  text: string;
  context?: string;    // for covered / resolved items — evidence or applied note
  analysis?: string;   // for missing items — gap + bridge suggestion
  locations?: number;  // for covered items — how many places in resume it appears
  status?: GapStatus;
  verification?: "deterministic" | "llm" | "user_applied";
}

export interface JobTitleReference {
  section: string;                       // e.g. "EXPERIENCE"
  type: "exact" | "partial" | "related"; // match strength
  text: string;                          // quoted resume text
}

export interface DetailedCategory {
  score: number;
  covered: DetailedRatingItem[];
  missing: DetailedRatingItem[];
  /** User applied a fix; not yet verified by scorer / deterministic check */
  resolved_by_user?: DetailedRatingItem[];
}

/** Gap the user acted on — sent to POST /api/analyze on rescore */
export interface AddressedGapAction {
  id: string;
  label: string;
  type: "qualification" | "responsibility" | "keyword";
  appliedText?: string;
  /** "skills" when the fix was an Add-to-Skills, not a bullet rewrite;
   *  "bullet" when the user wrote a new line themselves under a role;
   *  "title" when an Experience job title changed. The change log renders
   *  and undoes each differently. The api's parse_addressed_gaps picks known
   *  keys, so the extra fields are inert on the wire. */
  via?: "skills" | "bullet" | "title" | "summary";
  /** For via "bullet"/"title": the structured entry (`exp.0`). */
  entryPath?: string;
  /** For via "title": the role as it read before the change. */
  originalText?: string;
  /**
   * Words the server flagged as not backed by the résumé on the suggestion
   * that was applied (`unverified_terms` + `unverified_numerals`).
   *
   * ⚠️ Carried so the change log can mark them AFTER the fix lands. Aggressive
   * is the default tailoring mode, so these additions ship by design rather
   * than being dropped — which only stays honest while the mark is visible,
   * and the version picker's badge goes away on apply. Like the other extra
   * keys here it is inert on the wire: the api's `parse_addressed_gaps` picks
   * known keys.
   */
  unverifiedTerms?: string[];
}

export interface JobTitleRating {
  matched: boolean;
  jd_title: string;
  resume_title: string;
  score: number;
  detail: string;
  references?: JobTitleReference[]; // quotes from resume where title/role appears
}

export interface ContextualKeyword {
  keyword: string;
  count: number;
}

export interface KeywordsRating {
  /** Categorised keyword data (new schema) */
  direct_skills?: { found: string[]; missing: string[] };
  contextual?: { found: ContextualKeyword[]; missing: string[] };
  /** Legacy flat arrays — present when backend returns old format */
  found?: string[];
  missing?: string[];
  found_count: number;
  total_count: number;
}

export interface RatingsData {
  // Legacy fields (always present for backwards compat)
  match_score: number;
  criteria: Criterion[];
  whats_working: string[];
  gaps: string[];
  verdict: string;
  // New detailed fields (present when using new scoring schema)
  overall_score?: number;
  job_title?: JobTitleRating;
  qualifications?: DetailedCategory;
  responsibilities?: DetailedCategory;
  keywords?: KeywordsRating;
  /** Read-only fit factors (location / seniority / culture) pulled out of
   *  qualifications/responsibilities — shown for context, not as fixable gaps. */
  role_context?: { text: string; analysis?: string }[];
}

export function isDetailedRatings(r: RatingsData): r is RatingsData & {
  overall_score: number;
  job_title: JobTitleRating;
  qualifications: DetailedCategory;
  responsibilities: DetailedCategory;
  keywords: KeywordsRating;
} {
  // Check the arrays, not just the objects holding them.
  //
  // This used to test the four categories for truthiness only, while promising
  // callers a DetailedCategory whose `missing` and `covered` are arrays. A
  // payload shaped { score, covered } with `missing` absent passed, and every
  // consumer then dereferenced it: deriveWorkQueue iterated it, fixEverything
  // filtered it, TailorDimensionChips spread it. The first one to run threw
  // "undefined is not iterable" and the whole page fell through to the root
  // error boundary — a black screen after clicking Analyze.
  //
  // A predicate that does not check what it claims is worse than none at all:
  // TypeScript stops asking, so none of those call sites look unsafe. A
  // malformed payload should degrade to the simple view, never take the page
  // down, so the shape test lives here where all of them already gate.
  const cat = (c: unknown): boolean =>
    !!c
    && Array.isArray((c as DetailedCategory).missing)
    && Array.isArray((c as DetailedCategory).covered);
  return !!(
    cat(r.qualifications)
    && cat(r.responsibilities)
    && r.keywords
    && r.job_title
  );
}

export interface DiffLine {
  type: "add" | "remove" | "context" | "hunk";
  text: string;
}

export interface ChangeRationale {
  type: "added" | "removed" | "rewrote";
  text: string;
  previous?: string;
  why: string;
}

export interface Source {
  title: string;
  url: string;
}

export interface ResumeRecord {
  id: string;
  folder: string;
  company: string;
  role: string;
  model_used: string;
  tex_path: string | null;
  pdf_url: string | null;
  score: number | null;
  verdict: string | null;
  /** Job description text from the last tailor run — used to prefill Builder when tailoring again. */
  job_description?: string | null;
  resume_doc?: Record<string, unknown> | null;
  applied_patch?: Record<string, unknown> | null;
  renderer?: "legacy" | "structured" | null;
  schema_version?: number | null;
  /** Lowercase segment for public URL `/r/?id=<public_slug>`. */
  public_slug?: string | null;
  /** Single primary resume per account (library ordering + “default link” UX). */
  is_default?: boolean;
  created_at: string;
  user_id?: string;
  criteria?: Criterion[];
}

export interface GenerationResult {
  folder: string | null;
  baseFolder: string | null;
  baseLoaded: boolean | null;
  texPath: string | null;
  pdfUrl: string | null;
  ratings: RatingsData | null;
  diff: DiffLine[];
  adds: number;
  removes: number;
  rationales: ChangeRationale[];
  sources: Source[];
  latexPreview: string;
  status: string;
}

// ── Parsed resume tree (for the bullet editor) ────────────────────────────
//
// We keep this *deliberately shallow* — sections → entries → bullets — because
// that's the only structure users actually edit. Headers stay as a single
// string; we don't try to reverse-engineer the LaTeX macro that built them
// (different templates use different commands and parsing all of them is a
// rabbit hole). Instead, on save we splice edited bullet text back into the
// original .tex by line offsets the parser captured. Lossless round-trip,
// zero re-formatting risk.
export interface ParsedBullet {
  id: string;       // stable client-side id (uuid-ish)
  text: string;     // plain text — \textbf{x} / **x** rendered as **x** in the editor
  texLine: number;  // 0-indexed line in source .tex (-1 for newly added bullets)
}

export interface ParsedEntry {
  header: string;              // e.g. "Bloomberg | Senior SWE | 2022-Present"
  // ── Per-entry bookkeeping the backend uses to do block-replace on save.
  // The frontend treats these as opaque pass-through fields — never mutate
  // them; only mutate `bullets` (add / remove / reorder freely).
  headerLine?: number;
  indent?: string;
  useListMacros?: boolean;
  bulletBlockStart?: number;
  bulletBlockEnd?: number;
  bullets: ParsedBullet[];
}

export interface ParsedSection {
  name: string;                // e.g. "Experience", "Projects"
  entries: ParsedEntry[];
  editable: boolean;           // backend-driven; presently no sections are locked
}

// Contact header — name, location, links, email, phone. Lives in the LaTeX
// preamble between marker comments so the parser can find / rewrite it
// losslessly. May be `null` for very old resumes that predate the markers
// AND don't have any tabular header at all.
export interface ParsedContact {
  blockStart:   number;
  blockEnd:     number;
  marked:       boolean;
  /** True when the parser couldn't find a real marker block and is handing
   *  back a default-filled synthetic; the splicer inserts a fresh block on
   *  save so subsequent edits become a normal in-place rewrite. */
  synthetic?:   boolean;
  name:         string;
  location:     string;
  website:      string;
  websiteUrl:   string;
  linkedin:     string;
  linkedinUrl:  string;
  github:       string;
  githubUrl:    string;
  email:        string;
  phone:        string;
  locationLabel?: string;
  emailLabel?: string;
  phoneLabel?: string;
  customFields?: Array<{ id: string; label: string; value: string }>;
}

export interface ParsedResume {
  sections: ParsedSection[];
  rawTex: string;              // original .tex — needed so backend can splice
  contact?: ParsedContact | null;
  pdfLayout?: {
    pageSize?: "a4" | "letter";
    density?: "compact" | "standard" | "spacious";
    fontScale?: -1 | 0 | 1;
  };
}

// SSE event shapes from Python backend
export type SSEEvent =
  | { event: "status";  msg: string }
  | { event: "chunk";   text: string }
  | { event: "sources"; urls: Source[] }
  | { event: "search_query";  query: string }                 // Live: a web search query from this AI run
  | { event: "search_source"; title: string | null; url: string }  // Live: a page cited from web research
  | { event: "base";    folder: string; loaded: boolean; chars: number }
  | { event: "diff";    data: DiffLine[]; adds: number; removes: number }
  | { event: "rationales"; data: ChangeRationale[] }
  | { event: "ratings"; data: RatingsData }
  | { event: "structured_doc"; data: Record<string, unknown> }
  | { event: "saved";   folder: string; tex_path: string }
  | { event: "pdf";     url: string }
  | { event: "storage"; artifact: "pdf" | "tex"; stored: boolean; url?: string; reason?: string }
  | { event: "done" }
  | { event: "error";   msg: string };

export type { ResumeDoc, ResumeTemplate } from "@/lib/resumeDoc";
export type { ResumeEdit, ResumeEditOp, LlmResumePatch } from "@/lib/resumeEdits";

export interface AdminAnalyticsSummary {
  total_runs: number;
  total_tokens: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  /** USD estimate summed from per-model rates; 0 when all-local/free. */
  cost_usd?: number | null;
  /** Paid models missing a price entry (cost undercount warning). */
  unpriced_models?: string[];
  success_runs: number;
  failed_runs: number;
  failure_rate_pct: number;
  unique_users: number;
  unique_tools: number;
  unique_models: number;
}

export interface AdminAnalyticsToolRow {
  tool_name: string;
  runs: number;
  tokens: number;
  prompt_tokens: number;
  completion_tokens: number;
  tokens_per_run: number;
}

export interface AdminAnalyticsUserRow {
  user_id: string;
  user_email: string | null;
  runs: number;
  tokens: number;
  tools: Record<string, number>;
}

export interface AdminContactFunnel {
  reveals: number;
  unique_revealers: number;
  postings_revealed: number;
  copies: number;
  emails: number;
  action_rate_pct: number;
}

export interface AdminAnalyticsBusinessBlock {
  active_postings: number;
  skills_extracted: number;
  with_salary: number;
  h1b_sponsor_postings: number;
  companies: number;
  dol_employers: number;
  dol_poc_emails: number;
  company_contacts: number;
  job_contacts: number;
  contact_funnel: AdminContactFunnel;
}

/** One live (or recently seen) extraction worker heartbeat. */
export interface AdminExtractionWorker {
  worker_key?: string | null;
  hostname?: string | null;
  label?: string | null;
  platform?: string | null;
  arch?: string | null;
  gpu?: string | null;
  model?: string | null;
  base_url?: string | null;
  batch?: number | null;
  pid?: number | null;
  status?: string | null;
  last_extracted?: number;
  last_seen_at?: string | null;
}

export interface AdminAnalyticsJobsBlock {
  postings: {
    total: number;
    active: number;
    extracted: number;
    pending_extraction: number;
    old_pending_skipped?: number;
    extract_window_days?: number;
    /** Counts inside the claim window; waiting excludes rows the worker cannot claim. */
    window_extracted?: number;
    window_waiting?: number;
    window_unextractable?: number;
    posted_24h?: number;
    posted_7d?: number;
    us_active?: number;
    companies?: number;
    /** Distinct in-flight claim timestamps ≈ concurrent scan_worker processes. */
    active_extractors?: number;
    /** Rows still leased (requirement_concepts null, claimed within window). */
    claimed_inflight?: number;
    claim_window_minutes?: number;
    /** Live workers with host / OS / GPU identity (from heartbeats). */
    workers?: AdminExtractionWorker[];
    by_source: Array<{ source: string; active: number; last_24h?: number; extracted?: number }>;
    by_company: Array<{ company: string; active: number }>;
  };
  business?: AdminAnalyticsBusinessBlock;
  scan_runs: {
    total_runs: number;
    jobs_added: number;
    deactivated: number;
    extracted: number;
    extraction_failures: number;
    daily: Array<{ date: string; runs: number; jobs_added: number; extracted: number }>;
    recent: Array<{
      started_at: string;
      duration_ms: number | null;
      skip_fetch: boolean;
      fetched: number;
      upserted: number;
      deactivated: number;
      extracted: number;
      extraction_failures: number;
      error_count: number;
      worker?: AdminExtractionWorker | null;
    }>;
  };
  engagement: {
    apply_clicks: number;
    saves: number;
    hides: number;
    contacts?: AdminContactFunnel;
    unique_appliers: number;
    daily_applies: Array<{ date: string; applies: number }>;
    top_companies: Array<{ company: string; applies: number }>;
    top_postings: Array<{ title: string; company: string; applies: number }>;
    by_user: Array<{
      user_id: string;
      user_email: string | null;
      applies: number;
      postings: number;
      last_applied_at: string | null;
      companies: string[];
    }>;
  };
}

export interface AdminAnalyticsResponse {
  window_days: number;
  summary: AdminAnalyticsSummary;
  users: AdminAnalyticsUserRow[];
  tools: AdminAnalyticsToolRow[];
  models: Array<{ model: string; runs: number; tokens: number; cost_usd?: number; free?: boolean }>;
  daily: Array<{ date: string; runs: number; tokens: number; failures: number }>;
  activity: {
    total_analyses: number;
    unique_users: number;
    by_user: Array<{ user_id: string; user_email: string | null; analyses: number }>;
    daily: Array<{ date: string; analyses: number }>;
  };
  jobs?: AdminAnalyticsJobsBlock;
}

// ── Job Market analysis (GET /api/admin/job-market → admin_job_market RPC) ─────
export interface JobMarketSkill { skill: string; n: number; required: number; }

export interface AdminJobMarketResponse {
  generated_at: string;
  kpis: {
    active_us: number;
    employers: number;
    sources: number;
    families: number;
    onsite: number;
    hybrid: number;
    remote: number;
    salary_disclosed: number;
    h1b: number;
  };
  families: Array<{ family: string; n: number }>;
  work_model: Array<{ k: string; n: number }>;
  seniority: Array<{ k: string; n: number }>;
  salary: Array<{ family: string; n: number; p25: number; median: number; p75: number }>;
  trend: Array<{ wk: string; n: number }>;
  skills_overall: JobMarketSkill[];
  skills_by_family: Record<string, JobMarketSkill[]>;
  cached?: boolean;
}
