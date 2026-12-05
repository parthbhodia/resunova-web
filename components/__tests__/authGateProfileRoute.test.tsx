import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const mockSignInWithGoogle = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ usePathname: () => "/profile" }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@/lib/authSignOut", () => ({
  clearForceLandingAfterSignOut: vi.fn(),
  readForceLandingAfterSignOut: () => false,
  subscribeForceLandingAfterSignOut: () => () => {},
}));
vi.mock("@/lib/anonScan", () => ({
  signInWithGoogle: mockSignInWithGoogle,
  urlRequestsPublicAppView: () => false,
}));
vi.mock("@/components/SignInDialog", () => ({
  useSignInDialog: () => ({ openSignIn: vi.fn() }),
}));
vi.mock("@/components/LandingPage", () => ({ default: () => <div>Landing page</div> }));
vi.mock("@/components/app-shell/AppShellSkeleton", () => ({ default: () => <div>Loading app</div> }));

import AuthGate from "@/components/AuthGate";
import { gateContentFor } from "@/components/auth/gateContent";

describe("AuthGate account hub protection", () => {
  it("does not render the profile hub to a signed-out visitor", async () => {
    // /profile was in PUBLIC_ROUTES, so this route bypassed the gate entirely
    // and ProfilePage rendered its dashboard unauthenticated: the header read
    // "Signed in account" and the Sign out button was live.
    render(
      <AuthGate>
        <div>Signed in account</div>
      </AuthGate>,
    );

    // The gate names the destination it is protecting.
    expect(await screen.findByRole("heading", { name: gateContentFor("/profile").headline })).toBeInTheDocument();
    expect(screen.queryByText("Signed in account")).not.toBeInTheDocument();
    expect(screen.queryByText("Sign out")).not.toBeInTheDocument();
  });
});

describe("the gate's shape", () => {
  it("gives /profile the preview the page was designed around", async () => {
    // SignInRequiredPage is a two-column layout whose right half only appears
    // when a route supplies previewCards. /profile supplied none, so it fell
    // to the one-column branch. Its own entry says it was added so the gate
    // would NAME the destination; the cards were never written.
    const content = gateContentFor("/profile");
    expect(content.previewCards?.length).toBeGreaterThanOrEqual(2);
    expect(content.previewLabel).toBeTruthy();
  });

  it("⚠️ the preview illustrates the page and never claims to know the visitor", async () => {
    // The approved comp drew "Your résumé has the Pub/Sub work" and it was
    // cut: a personalised insight on the one surface where we provably know
    // nothing about who is reading. This is the assertion that keeps it out.
    const cards = gateContentFor("/profile").previewCards ?? [];
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      const copy = `${card.tag} ${card.text} ${card.hint ?? ""}`;
      expect(copy).not.toMatch(/\byour résumé has\b|\bwe (?:can )?see\b|\bbased on your\b/i);
    }
  });

  it("names the product, so the page does not read as an error", async () => {
    render(<AuthGate>{null}</AuthGate>);
    expect(await screen.findByText("Resunova")).toBeInTheDocument();
  });

  it("⚠️ the brand mark is NOT a link", async () => {
    // Every route out of this page is deliberate. The footer already offers
    // "Back to home"; a logo that navigates would put an unlabelled escape
    // hatch directly above the form the page exists to get filled in.
    const { container } = render(<AuthGate>{null}</AuthGate>);
    await screen.findByText("Resunova");
    const brand = container.querySelector("[data-gate-brand]");
    expect(brand).not.toBeNull();
    // ⚠️ Asserted on the WHOLE brand block, not on the wordmark text. The
    // first version of this test queried the text alone, so a mutation
    // wrapping only the LOGO in an anchor sailed through it.
    expect(brand?.closest("a")).toBeNull();
    expect(brand?.querySelector("a")).toBeNull();
  });
});
