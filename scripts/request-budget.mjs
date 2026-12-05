#!/usr/bin/env node
/**
 * Request budget: how much a page pulls from the API each time the server
 * renders it.
 *
 * WHY THIS EXISTS. For a week every public job page downloaded the API's full
 * list of postings (about 5 MB) to fill a side card. Next will not cache a
 * response over 2 MB, so it was fetched again on every render, and crawlers
 * render job pages about twice a second: about 823 GB of Railway egress in
 * seven days, and the Vercel project paused. Every unit test passed the whole
 * time. Nothing measured what a render costs.
 *
 * WHAT IT DOES. Runs a fake API that answers with responses the size of
 * production's and logs every request, starts the built site with `next start`
 * against it, renders each page that calls the API on the server, and fails
 * when a page:
 *   - reads more bytes from the API than its budget,
 *   - reads any single response over 2 MB (Next cannot cache it, so it is
 *     downloaded again on every render),
 *   - makes more API requests than its budget,
 *   - calls an endpoint the fake API does not know (add it here, with a
 *     production-sized answer, so its cost is measured),
 *   - makes no API request at all (the check cannot see that render: a
 *     cached page, or a build that points at another API), or
 *   - does not answer 200.
 *
 * HOW TO RUN. The build must point at the fake API, because Next bakes
 * NEXT_PUBLIC_API_URL into the build:
 *
 *   NEXT_PUBLIC_API_URL=http://127.0.0.1:8799 npm run build
 *   node scripts/request-budget.mjs
 *
 * CI does exactly this in the "Build" job (.github/workflows/ci.yml).
 *
 * A NEW PAGE THAT CALLS THE API ON THE SERVER belongs in ROUTES below, and a
 * new endpoint belongs in the fake API with an answer the size production
 * gives. Sizes were measured on production on 2026-12-01.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import http from "node:http";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const KB = 1024;
export const MB = 1024 * KB;
/** Next's data cache refuses anything larger, so it is fetched on every render. */
export const NEXT_CACHE_LIMIT_BYTES = 2 * MB;

const API_PORT = Number(process.env.REQUEST_BUDGET_API_PORT || 8799);
const SITE_PORT = Number(process.env.REQUEST_BUDGET_SITE_PORT || 3456);

/**
 * Pages rendered on the server that call the API, and what one render may cost.
 * A fresh posting id per run keeps a page cached by an earlier run from
 * passing without being rendered.
 */
export function routes(jobId) {
  return [
    {
      label: "job page",
      path: `/jobs/${jobId}/`,
      maxBytes: 64 * KB,
      maxRequests: 4,
      why: "one page per posting, rendered for crawlers around the clock",
    },
    {
      label: "jobs list",
      path: "/jobs/",
      maxBytes: 128 * KB,
      maxRequests: 2,
      why: "rendered on every request; page 1 also reads the stored summary (cached an hour)",
    },
    {
      label: "jobs list, page 2",
      path: "/jobs/?page=2",
      maxBytes: 128 * KB,
      maxRequests: 2,
      why: "rendered on every request",
    },
    {
      label: "sitemap",
      path: "/sitemap.xml",
      maxBytes: NEXT_CACHE_LIMIT_BYTES,
      maxRequests: 2,
      why: "one list of up to 20,000 job URLs, cached for 15 minutes",
    },
  ];
}

/**
 * What is wrong with one render, in sentences. Empty means within budget.
 * `requests` is what the fake API saw: [{ path, status, bytes }].
 */
export function evaluateRender(route, status, requests) {
  const problems = [];
  if (status !== 200) problems.push(`answered HTTP ${status}`);
  if (requests.length === 0) {
    problems.push(
      "made no API request, so this check cannot see what it costs " +
        "(a page cached by an earlier run, or a build that points at another API)",
    );
  }
  for (const r of requests) {
    if (r.status === 404) {
      problems.push(
        `asked for ${r.path}, which the fake API does not serve: add it to scripts/request-budget.mjs ` +
          "with an answer the size production gives",
      );
    }
    if (r.bytes > NEXT_CACHE_LIMIT_BYTES) {
      problems.push(
        `read ${formatBytes(r.bytes)} from ${r.path} in one response; Next cannot cache over ` +
          `${formatBytes(NEXT_CACHE_LIMIT_BYTES)}, so it is downloaded on every render`,
      );
    }
  }
  const total = requests.reduce((sum, r) => sum + r.bytes, 0);
  if (total > route.maxBytes) {
    problems.push(`read ${formatBytes(total)} from the API; the budget is ${formatBytes(route.maxBytes)}`);
  }
  if (requests.length > route.maxRequests) {
    problems.push(`made ${requests.length} API requests; the budget is ${route.maxRequests}`);
  }
  return problems;
}

export function formatBytes(n) {
  if (n >= MB) return `${(n / MB).toFixed(1)} MB`;
  if (n >= KB) return `${(n / KB).toFixed(1)} KB`;
  return `${n} B`;
}

// ── The fake API ─────────────────────────────────────────────────────────────

const POSTED = "2026-11-28T00:00:00+00:00";
const id = (n) => `3f2b1c9e-8a47-4d1e-9c55-${String(n).padStart(12, "0")}`;
/** Words, not one repeated letter, so the page renders a believable description. */
const text = (chars) => {
  const words = "Design build and own services that move payments for millions of people every day ".split(" ");
  let out = "";
  for (let i = 0; out.length < chars; i += 1) out += `${words[i % words.length]} `;
  return out.slice(0, chars);
};

function posting(postingId, n) {
  return {
    id: postingId,
    title: `Backend Engineer ${n}`,
    company: `Company ${n}`,
    companySlug: `company-${n}`,
    companyDomain: "",
    url: `https://example.com/jobs/${n}`,
    location: "Austin, TX",
    postedAt: POSTED,
    workModel: "hybrid",
    employmentType: "full_time",
    industry: "Technology",
    country: null,
  };
}

/**
 * Answers keyed by path, each the size production gives:
 * - /api/seo/job-urls: up to 20,000 ids and dates.
 * - /api/seo/jobs-page: 50 short rows.
 * - /api/jobs/{id}: one posting with its description.
 * - /api/seo/jobs/{id}/similar: up to five short rows.
 * - /api/seo/jobs/{id}/more-at-company: up to five short rows.
 * - /api/seo/jobs-hub: the stored /jobs/ summary, 5.8 KB on real rows and
 *   under 12 KB at every cap (resunova-api test_jobs_hub.py); this one is
 *   built at the cap.
 *
 * Deliberately absent: /api/seo/jobs, the full list with descriptions (973
 * postings were 4,137,410 bytes). It is retired, so a render that asks for it
 * gets a 404 here and fails the check.
 */
export function apiAnswer(pathname, searchParams) {
  if (pathname === "/api/seo/job-urls") {
    const max = Math.min(Number(searchParams.get("max_urls") || 20000), 20000);
    return { jobs: Array.from({ length: max }, (_, n) => ({ id: id(200000 + n), postedAt: POSTED })), generatedAt: POSTED };
  }
  if (pathname === "/api/seo/jobs-page") {
    const perPage = Math.min(Number(searchParams.get("per_page") || 50), 100);
    const jobs = Array.from({ length: perPage }, (_, n) => {
      const { id: rowId, title, company, location, postedAt, workModel } = posting(id(300000 + n), n);
      return { id: rowId, title, company, location, postedAt, workModel };
    });
    return { jobs, hasMore: true, generatedAt: POSTED };
  }
  if (pathname === "/api/seo/jobs-hub") return jobsHubAnswer();
  const sideCard = /^\/api\/seo\/jobs\/([^/]+)\/(similar|more-at-company)$/.exec(pathname);
  if (sideCard) {
    return {
      jobs: [1, 2, 3, 4, 5].map((n) => {
        const { id: rowId, title, company, companySlug, companyDomain, location, workModel, employmentType } =
          posting(id(400000 + n), n);
        return { id: rowId, title, company, companySlug, companyDomain, location, workModel, employmentType };
      }),
    };
  }
  const detail = /^\/api\/jobs\/([^/]+)\/?$/.exec(pathname);
  if (detail) {
    return {
      ...posting(decodeURIComponent(detail[1]), 0),
      jdText: text(6000),
      salaryMin: 150000,
      salaryMax: 190000,
      salaryCurrency: "USD",
      salaryPeriod: "year",
      seniority: "senior",
      isActive: true,
      totalRequirements: 12,
    };
  }
  return null;
}

export function jobsHubAnswer() {
  const card = (n) => {
    const { id: rowId, title, company, companyDomain, location, workModel } = posting(id(500000 + n), n);
    return { id: rowId, title, company, companyDomain, location, workModel, payTopUsd: 185000, postedAt: POSTED };
  };
  const days = Array.from({ length: 30 }, (_, n) => ({ date: `2026-11-${String(n + 1).padStart(2, "0")}`, count: 3000 + n }));
  return {
    version: 1,
    generatedAt: POSTED,
    windowDays: 30,
    totals: { open: 92251, week: 28081, remote: 8044, h1b: 34696, entry: 20807, pay150k: 6816 },
    daily: days,
    fields: Array.from({ length: 8 }, (_, n) => ({ family: `family${n}`, count: 9000 - n * 900 })),
    metros: Array.from({ length: 8 }, (_, n) => ({
      slug: `metro-${n}`, label: `Metro City ${n}, ST`, count: 4000 - n * 300, week: 900,
      daily: Array.from({ length: 14 }, (_, d) => 100 + d * 10),
    })),
    companies: Array.from({ length: 12 }, (_, n) => ({ name: `Company Name ${n}`, domain: `company${n}.com`, count: 1800 - n * 100 })),
    realOpenings: { checked: 27000, noReposts: 25800 },
    featured: Array.from({ length: 6 }, (_, n) => card(n)),
    latest: Array.from({ length: 8 }, (_, n) => card(10 + n)),
  };
}

function startFakeApi(log) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${API_PORT}`);
    const answer = req.method === "GET" ? apiAnswer(url.pathname, url.searchParams) : null;
    const body = Buffer.from(JSON.stringify(answer ?? { error: "not_found" }));
    const status = answer ? 200 : 404;
    log.push({ path: req.url, status, bytes: body.length });
    res.writeHead(status, { "content-type": "application/json", "content-length": body.length });
    res.end(body);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(API_PORT, "127.0.0.1", () => resolve(server));
  });
}

// ── The site ─────────────────────────────────────────────────────────────────

async function waitForSite(child) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`next start exited with code ${child.exitCode}`);
    try {
      await fetch(`http://127.0.0.1:${SITE_PORT}/robots.txt`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error("next start did not answer within 90 seconds");
}

async function main() {
  const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
  // A fetch cached by an earlier run would let a render pass without
  // touching the API. CI starts clean; a local rerun must too.
  rmSync(join(root, ".next", "cache", "fetch-cache"), { recursive: true, force: true });

  const log = [];
  const api = await startFakeApi(log);
  const site = spawn(join(root, "node_modules", ".bin", "next"), ["start", "-p", String(SITE_PORT)], {
    cwd: root,
    env: { ...process.env, PORT: String(SITE_PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let siteOutput = "";
  site.stdout.on("data", (d) => { siteOutput += d; });
  site.stderr.on("data", (d) => { siteOutput += d; });

  let failed = false;
  try {
    await waitForSite(site);
    log.length = 0; // the readiness probe is not a render

    for (const route of routes(randomUUID())) {
      log.length = 0;
      const res = await fetch(`http://127.0.0.1:${SITE_PORT}${route.path}`);
      await res.arrayBuffer();
      // Anything the render started after the response finished.
      await new Promise((r) => setTimeout(r, 300));
      const requests = [...log];
      const problems = evaluateRender(route, res.status, requests);
      const total = requests.reduce((sum, r) => sum + r.bytes, 0);
      console.log(
        `${problems.length ? "FAIL" : "ok  "}  ${route.label.padEnd(18)} ${String(requests.length).padStart(2)} requests  ` +
          `${formatBytes(total).padStart(9)} of ${formatBytes(route.maxBytes)}  (${route.why})`,
      );
      for (const r of requests) console.log(`        ${r.status} ${formatBytes(r.bytes).padStart(9)}  ${r.path}`);
      for (const p of problems) console.log(`      - ${p}`);
      if (problems.length) failed = true;
    }
  } catch (error) {
    failed = true;
    console.error(error instanceof Error ? error.message : String(error));
    console.error(siteOutput.slice(-4000));
  } finally {
    site.kill("SIGTERM");
    api.close();
  }

  if (failed) {
    console.error(
      "\nRequest budget exceeded. A page rendered on the server must not pull more from the API than its budget; " +
        "see scripts/request-budget.mjs for why.",
    );
    process.exit(1);
  }
  console.log("\nEvery page stayed within its request budget.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
