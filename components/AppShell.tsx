"use client";

/**
 * AppShell — persistent left sidebar (desktop / tablet) + mobile bottom tab bar.
 * Design reference: docs/PRODUCT_DESIGN.md (Linear × Notion × career coach).
 */

import { useEffect, useState, useCallback, type CSSProperties, type ReactNode } from "react";
import { tailorHref } from "@/lib/tailorRoute";
import { stashTailorPrefillFromLibrary } from "@/lib/tailorPrefill";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { UmbcProvider } from "@/contexts/UmbcContext";
import { signOutAndReturnHome } from "@/lib/authSignOut";
import { shouldRestorePostLoginDest, takePostLoginDest } from "@/lib/oauthRedirect";
import { getSupabaseClient } from "@/lib/supabase";
import { isInstitutionUser, isUmbcUser } from "@/lib/userDomainDetection";
import ResumeSidebar from "./ResumeSidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { RN_BUILDER_LAYOUT_ONLY_KEY } from "@/lib/resumeTemplateStudioPrefs";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "./app-shell/AppSidebar";
import { AppBottomNav } from "./app-shell/AppBottomNav";
import { BugReportDialog } from "./app-shell/BugReportDialog";
import { AppShellSidebarBridge } from "./app-shell/AppShellSidebarBridge";
import { FreeScanWelcomeBanner } from "./FreeScanWelcomeBanner";
import { useSignInDialog } from "./SignInDialog";
import { trackEvent } from "@/lib/analytics";
import { APP_VIEW_TITLES } from "@/lib/appViewTitle";
import { UpgradeDialogProvider } from "./UpgradeDialog";
import CheckoutReturnNotice from "./CheckoutReturnNotice";
import { ProductNoticesHost } from "./ProductNoticesHost";
import { NotificationBell } from "./NotificationBell";
import { WhatsNewHost } from "./WhatsNew";
import FirstRunWizard from "./FirstRunWizard";
import { RAIL_WIDTH, type AppView } from "./app-shell/nav-config";
import { apiFetch } from "@/lib/apiClient";

export type { AppView } from "./app-shell/nav-config";

type Theme = "dark" | "light";

function applyTheme(t: Theme) {
  document.documentElement.setAttribute("data-theme", t);
}

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    const saved = (localStorage.getItem("rn-theme") as Theme | null) || "light";
    setTheme(saved);
    applyTheme(saved);
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      localStorage.setItem("rn-theme", next);
      applyTheme(next);
      return next;
    });
  }, []);

  return [theme, toggle];
}

function readBuilderLayoutOnlyFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(RN_BUILDER_LAYOUT_ONLY_KEY) === "1";
  } catch {
    return false;
  }
}

export function useAppView(): AppView {
  const params = useSearchParams();
  // Signed-in users land on the Home hub by default; the anonymous free-scan
  // funnel always arrives with an explicit ?view=analyze (see AuthGate), so
  // defaulting the bare "/" to home never affects signed-out visitors.
  const raw = (params?.get("view") || "home").toLowerCase();
  const valid: AppView[] = [
    "home",
    "builder",
    "library",
    "analyze",
    "profile",
    "jobs",
    "cover-letter",
    "advisor",
    "account",
  ];
  return valid.includes(raw as AppView) ? (raw as AppView) : "home";
}

function AppShellBody({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { openSignIn } = useSignInDialog();
  const active = useAppView();

  /**
   * One `app_view` per in-app screen.
   *
   * ⚠️ NOT A DUPLICATE OF THE TITLED page_view IN layout.tsx, and the
   * difference is the whole reason it exists. That script can only read
   * `?view=` from the URL, and bare "/" is the marketing landing page for a
   * signed-out visitor and the app home for a signed-in one — nothing
   * available at script time can tell those apart, so it deliberately leaves
   * "/" titled as marketing. AppShell only renders when the app shell is
   * genuinely on screen, so its mount IS the disambiguation.
   *
   * A CUSTOM EVENT rather than a second page_view on purpose: whether GA4's
   * enhanced measurement fires page_view on history changes is a property
   * setting this code cannot read, so sending our own would double-count
   * wherever it is enabled. An `app_view` with a `view` param is queryable
   * either way.
   */
  useEffect(() => {
    const title = APP_VIEW_TITLES[active];
    if (title) {
      try { document.title = title; } catch { /* ignore */ }
    }
    trackEvent("app_view", { view: active });
  }, [active]);
  const onTemplateBuilderPage =
    (pathname ?? "").replace(/\/$/, "") === "/template-builder";
  // /templates used to live here and needed this check for nav highlighting.
  // It moved to the (marketing) group so it would server-render, so AppShell
  // never mounts on that route again and this would be permanently false.
  const onTailor2Page =
    (pathname ?? "").replace(/\/$/, "") === "/tailor-2";
  const onInterviewPrepPage =
    (pathname ?? "").replace(/\/$/, "") === "/interview-prep";
  const onCareerProfilePage =
    (pathname ?? "").replace(/\/$/, "") === "/profile";
  const isMobile = useIsMobile();
  const flowRaw = (searchParams?.get("flow") || "tailor").toLowerCase();
  const builderFlow: "tailor" | "template" =
    flowRaw === "template" ? "template" : "tailor";
  const [layoutOnlyForNav, setLayoutOnlyForNav] = useState(readBuilderLayoutOnlyFlag);
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isUmbc, setIsUmbc] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [advisorAllowed, setAdvisorAllowed] = useState(false);
  const [mobileBugReportOpen, setMobileBugReportOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseClient();

    const syncAdvisorAccess = async (accessToken?: string | null) => {
      if (!accessToken) {
        setAdvisorAllowed(false);
        return;
      }
      try {
        const resp = await apiFetch("/api/advisor-access");
        if (!resp.ok) {
          setAdvisorAllowed(false);
          return;
        }
        const json = (await resp.json()) as { allowed?: boolean };
        setAdvisorAllowed(json.allowed === true);
      } catch {
        setAdvisorAllowed(false);
      }
    };

    const syncInstitutionStudent = async (
      email?: string | null,
      accessToken?: string | null,
    ) => {
      if (!accessToken) return;
      if (!isInstitutionUser(email)) return;
      try {
        await apiFetch("/api/sync-institution-student", { method: "POST" });
      } catch {
        // Best-effort sync only; never block shell render/auth UX.
      }
    };

    // Warm the jobs feed (data + its JS chunk) as soon as a signed-in session is
    // known, so the Jobs tab opens instantly instead of fetching on first open.
    // Dynamic import keeps the heavy JobsFeed module out of the shell bundle.
    const warmJobsFeed = (accessToken?: string | null) => {
      if (!accessToken) return;
      void import("@/components/JobsFeed").then((m) => m.prefetchJobsFeed()).catch(() => {});
    };

    // After OAuth, send the user back to where they started sign-in (e.g.
    // /refer/?s=… or ?view=jobs) when Supabase dropped them on the bare origin.
    // One-shot; only restores from bare `/` so a successful landing on /refer
    // is not undone the next time this shell mounts. See signInWithGoogle.
    const restorePostLoginDest = () => {
      if (typeof window === "undefined") return;
      const dest = takePostLoginDest();
      if (!dest) return;
      try {
        const here = window.location.pathname + window.location.search;
        if (shouldRestorePostLoginDest(here, dest)) router.replace(dest);
      } catch {
        /* ignore */
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      setAuthChecked(true);
      setIsUmbc(isUmbcUser(currentUser?.email));
      void syncAdvisorAccess(data.session?.access_token);
      void syncInstitutionStudent(currentUser?.email, data.session?.access_token);
      warmJobsFeed(data.session?.access_token);
      if (currentUser) restorePostLoginDest();
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_ev, s) => {
      const currentUser = s?.user ?? null;
      setUser(currentUser);
      setIsUmbc(isUmbcUser(currentUser?.email));
      void syncAdvisorAccess(s?.access_token);
      void syncInstitutionStudent(currentUser?.email, s?.access_token);
      if (_ev === "SIGNED_IN") {
        warmJobsFeed(s?.access_token);
        restorePostLoginDest();
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setLayoutOnlyForNav(readBuilderLayoutOnlyFlag());
  }, [searchParams?.toString(), active]);

  const switchView = (next: AppView) => {
    router.push(`/?view=${next}`);
    setHistoryOpen(false);
  };

  const goBuilderFlow = (flow: "tailor" | "template") => {
    if (flow === "tailor") {
      try {
        sessionStorage.removeItem(RN_BUILDER_LAYOUT_ONLY_KEY);
      } catch {
        /* ignore */
      }
    }
    if (flow === "tailor") {
      router.push(tailorHref({ intentJob: true }));
    } else {
      router.push(`/?view=builder&flow=${flow}`);
    }
    setHistoryOpen(false);
  };

  const onSignOut = () => {
    void signOutAndReturnHome();
  };

  // Anonymous free-scan visitor (AuthGate let them in via /?view=analyze):
  // locked nav items open the one shared sign-in modal instead of their views.
  const anonMode = authChecked && !user;
  const onSignIn = () => openSignIn();

  const initial = (user?.email || "?").charAt(0).toUpperCase();
  /**
   * For the account menu header. Google sign-in fills `full_name`; email
   * sign-up fills neither, and the menu falls back to the address rather than
   * inventing a name — the one thing it exists to tell you is which account
   * you are in, so a guess there is worse than a blank.
   */
  const userName =
    (typeof user?.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null) ??
    (typeof user?.user_metadata?.name === "string" ? user.user_metadata.name : null);
  const builderActive = active === "builder" || onTemplateBuilderPage || onTailor2Page;
  const navBuilderSubflow: "tailor" | "template" = onTemplateBuilderPage
    ? "template"
    : builderActive && builderFlow === "tailor" && layoutOnlyForNav
      ? "template"
      : builderFlow;

  return (
    <UmbcProvider isUmbc={isUmbc}>
      <TooltipProvider delay={0}>
        <SidebarProvider
          className="app-shell-root min-h-dvh max-h-dvh overflow-hidden bg-background"
          style={
            {
              "--sidebar-width": RAIL_WIDTH,
              "--sidebar-width-icon": RAIL_WIDTH,
            } as CSSProperties
          }
        >
          <AppShellSidebarBridge>
            {!isMobile && (
              <AppSidebar
                active={active}
                onTemplateBuilderPage={onTemplateBuilderPage}
                onInterviewPrepPage={onInterviewPrepPage}
                onCareerProfilePage={onCareerProfilePage}
                builderActive={builderActive}
                navBuilderSubflow={navBuilderSubflow}
                advisorAllowed={advisorAllowed}
                isUmbc={isUmbc}
                theme={theme}
                onToggleTheme={toggleTheme}
                userInitial={initial}
                userName={userName}
                userEmail={user?.email ?? null}
                onHistoryOpenChange={setHistoryOpen}
                onSwitchView={switchView}
                onGoBuilderFlow={goBuilderFlow}
                onSignOut={onSignOut}
                anonMode={anonMode}
                onSignIn={onSignIn}
              />
            )}

            <SidebarInset
              key={active}
              className="app-shell-main app-shell-view-pane min-h-0 flex-1 flex-col overflow-hidden pb-14 md:pb-0"
            >
              <FreeScanWelcomeBanner userId={user?.id ?? null} isUmbc={isUmbc} />
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
            </SidebarInset>

            <AppBottomNav
              active={active}
              builderActive={builderActive}
              onSelect={switchView}
              onBuilder={() => goBuilderFlow("tailor")}
              theme={theme}
              onToggleTheme={toggleTheme}
              onHistoryOpen={() => setHistoryOpen(true)}
              onBugReport={() => setMobileBugReportOpen(true)}
              onSignOut={onSignOut}
              userInitial={initial}
              advisorAllowed={advisorAllowed}
              anonMode={anonMode}
              onSignIn={onSignIn}
            />
            <BugReportDialog open={mobileBugReportOpen} onOpenChange={setMobileBugReportOpen} />
            {user ? <NotificationBell /> : null}
            {user ? <WhatsNewHost userId={user.id} /> : null}
            <FirstRunWizard user={user} isUmbc={isUmbc} />

            <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
              <SheetContent
                side="right"
                showCloseButton={false}
                className="w-[min(300px,92vw)] gap-0 p-0 sm:max-w-[300px]"
              >
                <SheetTitle className="sr-only">Resume history</SheetTitle>
                <ResumeSidebar
                  activeFolder={null}
                  onSelect={(folder, record) => {
                    try {
                      sessionStorage.removeItem(RN_BUILDER_LAYOUT_ONLY_KEY);
                    } catch {
                      /* ignore */
                    }
                    stashTailorPrefillFromLibrary({ resume_doc: record.resume_doc });
                    router.push(
                      tailorHref({ base: folder, intentJob: true }),
                    );
                    setHistoryOpen(false);
                  }}
                />
              </SheetContent>
            </Sheet>
          </AppShellSidebarBridge>
        </SidebarProvider>
      </TooltipProvider>
    </UmbcProvider>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <UpgradeDialogProvider>
      <AppShellBody>{children}</AppShellBody>
      <CheckoutReturnNotice />
      <ProductNoticesHost />
    </UpgradeDialogProvider>
  );
}
