/**
 * "Similar roles" for a public job page: the rules for what a row may say.
 *
 * The rows themselves are the API's nearest postings at other employers
 * (`fetchSimilarJobs` in lib/publicJobs.ts). A title-word ranking over the
 * whole public index used to back them up; it is gone because that index is
 * about 5 MB and was downloaded on every page render (see
 * components/seo/SimilarJobsCards.tsx).
 *
 * ⚠️ TWO RULES THIS FILE EXISTS TO HOLD.
 *
 * 1. NOTHING HERE CLAIMS A MATCH. The reader is signed out and has uploaded no
 *    résumé, so any percentage would be invented. A row says why a posting is
 *    near this one ("Remote · Full-time"), never how well it suits the person
 *    reading it.
 *
 * 2. A SHORT LIST IS WORSE THAN NO LIST. One lonely link under a heading reads
 *    as a broken section, so the caller renders nothing below MIN_SIMILAR.
 */
import type { PublicJob } from "@/lib/publicJobs";

/** Below this many results the caller renders no card at all. */
export const MIN_SIMILAR = 2;

/** Most rows a card shows. */
export const MAX_SIMILAR = 5;

/**
 * The one-line reason a posting sits in the list. Facts about the POSTING,
 * never a claim about the reader (rule 2). Empty when the posting states
 * nothing worth printing, which the caller renders as nothing rather than as
 * an empty separator run.
 */
export function similarityReason(job: Pick<PublicJob, "location" | "workModel" | "employmentType">, labels: {
  workModel?: (v: string) => string | null;
  employmentType?: (v: string) => string | null;
} = {}): string {
  const bits = [
    job.location || null,
    job.workModel ? (labels.workModel?.(job.workModel) ?? job.workModel) : null,
    job.employmentType ? (labels.employmentType?.(job.employmentType) ?? job.employmentType) : null,
  ].filter((b): b is string => !!b && b.trim().length > 0);
  return bits.join(" · ");
}
