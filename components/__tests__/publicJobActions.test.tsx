/**
 * The public job page says the right thing to whoever is reading it.
 *
 * ⚠️ THE BUG THIS EXISTS FOR. `/jobs/<id>` is a server component cached for an
 * hour, so it cannot know who is looking; the session is read in the browser
 * by these components. They used to take their label as `children` FROM the
 * server component, so only the element changed (a `Link` instead of a
 * `button`) and the words never did. A signed-in reader with a résumé on file
 * was told to "Upload your résumé" and shown a button reading "Sign in to view
 * contacts" that did not need them to sign in. It behaved correctly and said
 * the opposite, which is indistinguishable from broken.
 *
 * ⚠️ AND THE RULE THAT IS EASY TO FLIP BY ACCIDENT: the UNKNOWN state renders
 * the SIGNED-OUT copy. This page exists for search traffic, so the server HTML
 * has to carry the pitch for the visitor it was built for. A test that only
 * checks true and false would let `null` quietly start rendering the signed-in
 * version, which is a blank sales page to every crawler and first-time reader.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountAction, MatchResumeAction, ReaderText } from "@/components/seo/PublicJobActions";

const session: { current: boolean | null } = { current: null };
vi.mock("@/hooks/useReaderSignedIn", () => ({ useReaderSignedIn: () => session.current }));

const openSignIn = vi.fn();
vi.mock("@/components/SignInDialog", () => ({ useSignInDialog: () => ({ openSignIn }) }));

const stashAnalyzeJd = vi.fn();
vi.mock("@/lib/anonScan", () => ({ stashAnalyzeJd: (jd: string) => stashAnalyzeJd(jd) }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

const IN_APP = "/?view=jobs&job=abc-123";

beforeEach(() => {
  session.current = null;
  openSignIn.mockClear();
  stashAnalyzeJd.mockClear();
});

describe("matching a résumé against the posting", () => {
  it("sends a signed-in reader to the match, not to an upload", async () => {
    // The reported bug, in one assertion: they already have a résumé on file.
    session.current = true;
    render(<MatchResumeAction jd="a job description" inAppHref={IN_APP} />);
    const link = screen.getByRole("link", { name: "Match your résumé" });
    expect(link).toHaveAttribute("href", IN_APP);
    expect(screen.queryByText(/Upload your résumé/)).not.toBeInTheDocument();
  });

  it("asks a signed-out visitor for a résumé and carries the posting across", async () => {
    session.current = false;
    render(<MatchResumeAction jd="a job description" inAppHref={IN_APP} />);
    const link = screen.getByRole("link", { name: "Upload your résumé" });
    expect(link).toHaveAttribute("href", "/?view=analyze");
    await userEvent.click(link);
    expect(stashAnalyzeJd).toHaveBeenCalledWith("a job description");
  });

  it("shows the signed-out action while the session is still unknown", () => {
    session.current = null;
    render(<MatchResumeAction jd="jd" inAppHref={IN_APP} />);
    expect(screen.getByRole("link", { name: "Upload your résumé" })).toBeInTheDocument();
  });
});

describe("copy that depends on who is reading", () => {
  it("drops a free-tier pitch for someone already on an account", () => {
    session.current = true;
    const { container } = render(<ReaderText signedOut="Free with an account, 3 scans a day." />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps the pitch for a visitor, and for a crawler that has no session", () => {
    for (const state of [false, null] as const) {
      session.current = state;
      const { unmount } = render(<ReaderText signedOut="Free with an account, 3 scans a day." />);
      expect(screen.getByText("Free with an account, 3 scans a day.")).toBeInTheDocument();
      unmount();
    }
  });

  it("swaps a sentence that has a version for each reader", () => {
    session.current = true;
    const { unmount } = render(
      <ReaderText signedOut="Sign in to check for a recruiter." signedIn="See whether we have a recruiter." />,
    );
    expect(screen.getByText("See whether we have a recruiter.")).toBeInTheDocument();
    unmount();

    session.current = false;
    render(<ReaderText signedOut="Sign in to check for a recruiter." signedIn="See whether we have a recruiter." />);
    expect(screen.getByText("Sign in to check for a recruiter.")).toBeInTheDocument();
  });
});

describe("an action that needs an account", () => {
  it("stops telling a signed-in reader to sign in", async () => {
    session.current = true;
    render(
      <AccountAction ask="contacts" signedInHref={IN_APP} signedInLabel="View contacts">
        Sign in to view contacts
      </AccountAction>,
    );
    expect(screen.getByRole("link", { name: "View contacts" })).toHaveAttribute("href", IN_APP);
    expect(screen.queryByText(/Sign in/)).not.toBeInTheDocument();
  });

  it("asks a signed-out visitor to sign in, and opens the dialog for this action", async () => {
    session.current = false;
    render(
      <AccountAction ask="contacts" signedInHref={IN_APP} signedInLabel="View contacts">
        Sign in to view contacts
      </AccountAction>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in to view contacts" }));
    expect(openSignIn).toHaveBeenCalledWith({ ask: "contacts" });
  });

  it("keeps one label for an action whose words are true either way", () => {
    // Interview prep passes no signedInLabel: "Generate prep kit" reads the
    // same to both, and inventing a second string would be noise.
    session.current = true;
    render(
      <AccountAction ask="interview_prep" signedInHref={IN_APP}>
        Generate prep kit
      </AccountAction>,
    );
    expect(screen.getByRole("link", { name: "Generate prep kit" })).toBeInTheDocument();
  });
});

/**
 * ⚠️ A SOURCE PIN, because the page cannot be rendered here and because the
 * first fix missed a second copy of its own bug.
 *
 * `/jobs/[id]` is an async server component that awaits the API, so there is no
 * jsdom render to assert against. And the reader-aware components above are
 * only half the fix: the page also has a HEADER action row, and it carried a
 * plain `<Link>` reading "Match your résumé" shown to every reader — so a
 * signed-out visitor was told to match a résumé we do not have and sent to the
 * in-app view, while the rail two inches below told the same person to upload
 * one. Both rows must go through the component, or the page contradicts itself.
 *
 * This is deliberately a check on an ABSENCE (no bare in-app link), which is
 * the kind a behavioural test cannot make and the kind a later edit restores
 * without noticing.
 */
describe("the page routes every résumé action through the reader-aware component", () => {
  const SRC = readFileSync(
    join(process.cwd(), "app/(marketing)/jobs/[id]/page.tsx"),
    "utf8",
  ).replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

  it("has no bare link to the in-app view claiming a résumé is on file", () => {
    expect(SRC).not.toMatch(/<Link[^>]*href=\{inApp\}/);
    expect(SRC).not.toMatch(/Match your résumé<\/Link>/);
  });

  it("uses MatchResumeAction in BOTH the header and the rail", () => {
    expect(SRC.match(/<MatchResumeAction\b/g) ?? []).toHaveLength(2);
  });

  it("never hardcodes the signed-out copy in the page", () => {
    // The words live in the client component; a string here cannot adapt.
    expect(SRC).not.toMatch(/Upload your résumé/);
  });
});

describe("an action whose label is true either way", () => {
  it("keeps one label", () => {
    // Interview prep passes no signedInLabel: "Generate prep kit" reads the
    // same to both, and inventing a second string would be noise.
    session.current = true;
    render(
      <AccountAction ask="interview_prep" signedInHref={IN_APP}>
        Generate prep kit
      </AccountAction>,
    );
    expect(screen.getByRole("link", { name: "Generate prep kit" })).toBeInTheDocument();
  });
});
