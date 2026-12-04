/**
 * Tailor → Template Builder: "Change template" without losing the résumé.
 *
 * Tailor compiles every PDF through ONE fixed LaTeX layout
 * (`RESUME_STYLE_TEMPLATES` exposes only Harshibar, so its own template grid
 * never renders), and the only route to the visual templates was "Back to
 * templates" / the sidebar, which open the Template Builder empty — the
 * imported, tailored content stayed behind in Tailor.
 *
 * This hands the CURRENT content (upload + accepted bullet rewrites + field
 * edits — the same structure Tailor sends to rescore) to the Template Builder
 * through the existing structured prefill, and opens the builder straight on
 * the template gallery in change mode (`?changeTemplate=1`). Picking there
 * restyles only; the content arrives intact.
 */

import type { StructuredResume } from "@/store/resumeAnalyzeStore";
import { stashTemplateBuilderStructuredPrefillFromStructuredResume } from "@/lib/templateBuilderPrefill";

/** Where Tailor sends someone who wants to try another template. */
export const CHANGE_TEMPLATE_URL = "/template-builder/?changeTemplate=1";

/**
 * Stash the résumé as it currently stands in Tailor for the Template Builder.
 * Returns the URL to navigate to, or null when there is nothing usable to
 * carry (no structured résumé yet, or storage refused it) — callers must not
 * navigate then, or the person lands in an empty builder.
 */
export function handOffForTemplateChange(
  current: StructuredResume | null | undefined,
): string | null {
  if (!current) return null;
  return stashTemplateBuilderStructuredPrefillFromStructuredResume(current) ? CHANGE_TEMPLATE_URL : null;
}
