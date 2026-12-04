/**
 * The one-question bar a signed-out visitor sees above the jobs feed:
 * "What role are you looking for?". Picking a role narrows the feed they are
 * already looking at; nothing is hidden behind it and no sign-in is asked.
 *
 * Kept separate from the component so the selection rule is testable.
 */
import {
  ROLE_SUGGESTIONS, matchRoleSuggestions, titleTermsForSearch,
  type JobsBrowseSelection,
} from "@/lib/jobsTaxonomy";

/** Chips shown before anything is typed: one or two per field, not all software. */
export const POPULAR_GUEST_ROLES: readonly string[] = [
  "Software Engineer",
  "Data Analyst",
  "Product Manager",
  "Registered Nurse",
  "Accountant",
  "Marketing Manager",
  "Sales / Account Executive",
  "Graphic Designer",
];

/** Chips for what is typed so far; the popular set when nothing is typed. */
export function guestRoleChips(query: string, limit = 8): string[] {
  if (!query.trim()) return POPULAR_GUEST_ROLES.slice(0, limit);
  return matchRoleSuggestions(query, limit).map((r) => r.label);
}

const EMPTY: JobsBrowseSelection = {
  role: "", titleTerms: [], location: "", locationTerms: [], workModel: "", seniority: "",
};

/**
 * The selection the feed should load for `text`. A role the taxonomy knows is
 * searched by all its title words (the same rule as the search box), anything
 * else as typed. Location, remote and level already chosen are kept. Blank
 * text clears the role and returns to the unfiltered feed.
 */
export function guestRoleSelection(
  text: string,
  prev: JobsBrowseSelection | null,
): JobsBrowseSelection {
  const base = prev ?? EMPTY;
  const typed = text.trim().replace(/\s+/g, " ");
  if (!typed) return { ...base, role: "", titleTerms: [] };
  const preset = ROLE_SUGGESTIONS.find((r) => r.label.toLowerCase() === typed.toLowerCase());
  return {
    ...base,
    role: preset ? preset.label : typed,
    titleTerms: titleTermsForSearch(typed),
  };
}
