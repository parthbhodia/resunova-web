/**
 * The site's own "Jobs" links send a person to the in-app feed, and the public
 * list stays where search engines find it.
 *
 * `/jobs/` is a plain list of titles built for crawlers. It was also where the
 * landing page footer, the companies rail, the extension page and three blog
 * posts sent people, who got a list with no search, filters or match score while
 * the full feed sat one address away and needs no account.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JOBS_ENABLED, JOBS_ENTRY_HREF } from "@/lib/featureFlags";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const PEOPLE_FACING = [
  "components/LandingPage.tsx",
  "components/LandingTopCompanies.tsx",
  "components/ExtensionPage.tsx",
  "app/(marketing)/blog/ghost-jobs-duplicate-postings/page.tsx",
  "app/(marketing)/blog/salary-transparency-by-seniority/page.tsx",
  "app/(marketing)/blog/sp100-tech-hiring-2026/page.tsx",
];

describe("where a Jobs link sends a person", () => {
  it("is the in-app feed while the feed is on, and the public list when it is off", () => {
    expect(JOBS_ENTRY_HREF).toBe(JOBS_ENABLED ? "/?view=jobs" : "/jobs/");
  });

  it.each(PEOPLE_FACING)("%s does not link to the public list", (path) => {
    const source = read(path);
    // The list itself, not a posting under it (`/jobs/sponsors`, `/jobs/<id>`).
    expect(source).not.toMatch(/["'`]\/jobs\/?["'`]/);
    expect(source).toMatch(/JOBS_ENTRY_HREF|href="\/\?view=jobs"/);
  });
});

describe("what search engines still get", () => {
  it("the sitemap lists the public list and every posting under it", () => {
    const sitemap = read("app/sitemap.ts");
    expect(sitemap).toContain("${SITE_URL}/jobs/`");
    expect(sitemap).toContain("jobHref(job.id)");
  });

  it("the public list links each posting to its public page", () => {
    expect(read("app/(marketing)/jobs/page.tsx")).toContain("href={jobHref(job.id)}");
  });
});
