import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  listCompanies: vi.fn(),
  listPeople: vi.fn(),
  followCompany: vi.fn(),
  openSignIn: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/lib/supabase", () => ({ getSupabaseClient: () => ({}) }));
vi.mock("@/components/SignInDialog", () => ({ useSignInDialog: () => ({ openSignIn: mocks.openSignIn }) }));
vi.mock("@/lib/companyReferrers", async (orig) => ({
  ...(await orig<typeof import("@/lib/companyReferrers")>()),
  listOpenReferralCompanies: mocks.listCompanies,
  listOpenReferrersForCompany: mocks.listPeople,
}));
// The directory first asks the API for company logos. Without this mock that is
// a real request: it fails at once where no API is configured, but where one is
// (Vercel's build sets the address) it can outlast the test's wait, and the
// company list never appears.
vi.mock("@/lib/jobsApi", async (orig) => ({
  ...(await orig<typeof import("@/lib/jobsApi")>()),
  fetchFeaturedCompanies: async () => [],
}));
vi.mock("@/lib/deskAlerts", async (orig) => ({
  ...(await orig<typeof import("@/lib/deskAlerts")>()),
  followCompany: mocks.followCompany,
}));

import { FindReferrer } from "@/components/refer/FindReferrer";

const STRIPE = {
  company: "Stripe",
  companySlug: "stripe",
  companyDomain: "stripe.com",
  companyLocation: "",
  companyWebsite: "",
  openCount: 1,
  referredCount: 0,
};

beforeEach(() => {
  mocks.listCompanies.mockReset().mockResolvedValue({ ok: true, data: [STRIPE] });
  mocks.listPeople.mockReset().mockResolvedValue({ ok: true, data: [] });
  mocks.followCompany.mockReset().mockResolvedValue("followed");
  mocks.openSignIn.mockReset();
});

async function filterFor(text: string) {
  render(<FindReferrer />);
  await screen.findByRole("heading", { name: "Stripe" });
  await userEvent.type(screen.getByLabelText("Filter companies"), text);
}

describe("following a company with no open referrer", () => {
  it("offers to follow the company a filter found nothing for", async () => {
    await filterFor("Figma");
    expect(screen.getByText("No companies match that filter.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tell me when someone at Figma can refer me" }));
    expect(mocks.followCompany).toHaveBeenCalledWith("Figma");
    expect(await screen.findByRole("status")).toHaveTextContent("When someone at Figma opens a referral desk, we'll email you once");
    expect(screen.queryByRole("button", { name: /Tell me when/ })).not.toBeInTheDocument();
  });

  it("does not offer it for one typed letter", async () => {
    await filterFor("Q");
    expect(screen.getByText("No companies match that filter.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tell me when/ })).not.toBeInTheDocument();
  });

  it("does not offer it while the directory has a match", async () => {
    await filterFor("Str");
    expect(screen.queryByRole("button", { name: /Tell me when/ })).not.toBeInTheDocument();
  });

  it("opens sign-in with the follow's own words for a signed-out reader", async () => {
    mocks.followCompany.mockResolvedValue("sign_in");
    await filterFor("Figma");
    await userEvent.click(screen.getByRole("button", { name: /Tell me when someone at Figma/ }));
    expect(mocks.openSignIn).toHaveBeenCalledWith({ ask: "referral_follow" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tell me when someone at Figma/ })).toBeEnabled();
  });

  it("keeps the button after a failure so the person can try again", async () => {
    mocks.followCompany.mockResolvedValue("error");
    await filterFor("Figma");
    await userEvent.click(screen.getByRole("button", { name: /Tell me when someone at Figma/ }));
    expect(await screen.findByRole("status")).toHaveTextContent("Couldn't save that. Try again.");
    expect(screen.getByRole("button", { name: /Tell me when someone at Figma/ })).toBeEnabled();
  });

  it("starts over when the person types another company", async () => {
    await filterFor("Figma");
    await userEvent.click(screen.getByRole("button", { name: /Tell me when someone at Figma/ }));
    await screen.findByRole("status");
    await userEvent.type(screen.getByLabelText("Filter companies"), "x");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tell me when someone at Figmax can refer me" })).toBeInTheDocument();
  });

  it("offers it on a listed company whose desks have all closed", async () => {
    render(<FindReferrer />);
    await userEvent.click(await screen.findByRole("button", { name: /Stripe/ }));
    expect(await screen.findByText(/No open referral profiles at this company/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tell me when someone at Stripe can refer me" }));
    expect(mocks.followCompany).toHaveBeenCalledWith("Stripe");
  });
});
