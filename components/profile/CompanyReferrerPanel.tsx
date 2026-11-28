"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import {
  REFERRAL_REQUEST_STATUS_LABELS,
  REFERRAL_REQUEST_STATUS_TONES,
  REFERRAL_REQUEST_STATUSES,
  REFERRER_LIMITS,
  REFERRER_PROFILE_REQUIRED,
  deleteReferralRequest,
  fetchMyReferralRequests,
  fetchMyReferrerProfile,
  openRequestCount,
  referralRequestPipeline,
  referralRequestsThisMonth,
  referralCandidatePath,
  referrerInitials,
  isUsableCompanyUrl,
  referrerPublicPath,
  safeHttpUrl,
  openReferralResumePdf,
  updateReferralRequestStatus,
  upsertMyReferrerProfile,
  type CompanyReferralRequest,
  type CompanyReferrer,
  type ReferralRequestStatus,
} from "@/lib/companyReferrers";
import {
  REFERRAL_NOTE_COPY_FAILED,
  buildReferralNote,
  copyText,
  hasReferralNoteBody,
  referralNoteSubject,
} from "@/lib/referralNote";
import { REFERRAL_REWARD_DAYS } from "@/lib/referralRewards";
import { ReferralRewardsCard } from "@/components/profile/ReferralRewardsCard";
import { ReferralNotifyCard } from "@/components/profile/ReferralNotifyCard";
import {
  onReferralInboxRefresh,
  persistLastSeenReferral,
  setReferralInboxOpen,
} from "@/lib/productNotices";
import { FeedbackToastCard, type FeedbackToastVariant } from "@/components/FeedbackToastCard";
import { ReferrerName } from "@/components/refer/ReferrerName";
import { SentReferralsCard } from "@/components/profile/SentReferralsCard";

const cardStyle: CSSProperties = {
  borderRadius: 18,
  border: "1px solid var(--border)",
  background: "var(--surface)",
  boxShadow: "var(--shadow-card)",
};

const fieldStyle: CSSProperties = {
  width: "100%",
  borderRadius: 12,
  border: "1px solid var(--border)",
  background: "var(--surface2)",
  padding: "12px 14px",
  fontSize: 14,
  color: "var(--text)",
  fontFamily: "inherit",
};

function NoteButton({
  row,
  referrerName,
  referrerTitle,
  referrerCompany,
}: {
  row: CompanyReferralRequest;
  referrerName: string;
  referrerTitle: string;
  referrerCompany: string;
}) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const [toast, setToast] = useState<{ title: string; description: string; variant: FeedbackToastVariant } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const onCopy = async () => {
    const referrer = { displayName: referrerName, title: referrerTitle, company: referrerCompany };
    const note = buildReferralNote(row, referrer);
    const ok = await copyText(`${referralNoteSubject(row, referrer)}\n\n${note}`);
    setCopied(ok ? "copied" : "failed");
    if (ok) {
      setToast({
        title: "Referral note copied",
        description: "Paste it into your ATS or an email. Add your reason for vouching for them before you send it.",
        variant: "success",
      });
    } else {
      setToast({
        title: "Could not copy",
        description: REFERRAL_NOTE_COPY_FAILED,
        variant: "error",
      });
    }
    window.setTimeout(() => setCopied("idle"), 2400);
  };

  if (!hasReferralNoteBody(row)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => void onCopy()}
        style={{
          border: "1px solid var(--border)",
          background: "var(--surface)",
          color: "var(--accent-ink)",
          borderRadius: 10,
          padding: "6px 10px",
          fontWeight: 800,
          fontSize: 13,
          cursor: "pointer",
        }}
      >
        {copied === "copied" ? "Note copied" : "Copy referral note"}
      </button>
      {toast ? (
        <FeedbackToastCard
          variant={toast.variant}
          role={toast.variant === "error" ? "alert" : "status"}
          title={toast.title}
          description={toast.description}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </>
  );
}

const pillTones: Record<"neutral" | "green" | "amber" | "blue" | "red", CSSProperties> = {
  neutral: { background: "var(--surface2)", color: "var(--muted)" },
  green: { background: "var(--green-bg)", color: "var(--green-ink)" },
  amber: { background: "var(--amber-bg)", color: "var(--amber-ink)" },
  blue: { background: "var(--accent-bg)", color: "var(--accent-ink)" },
  red: { background: "var(--red-bg)", color: "var(--red-ink)" },
};

function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...cardStyle, ...style }}>{children}</div>;
}

function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof pillTones }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", borderRadius: 999, padding: "4px 10px", fontSize: 11, fontWeight: 800, ...pillTones[tone] }}>
      {children}
    </span>
  );
}

function Avatar({ name, size = 64 }: { name: string; size?: number }) {
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: "var(--surface3)",
        color: "var(--text)",
        display: "grid",
        placeItems: "center",
        fontSize: size * 0.38,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {referrerInitials(name)}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: "none",
        background: "var(--accent)",
        color: "var(--on-fill)",
        borderRadius: 12,
        padding: "12px 16px",
        fontWeight: 800,
        fontSize: 14,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.7 : 1,
      }}
    >
      {children}
    </button>
  );
}

/**
 * Shown when the company website fails `isUsableCompanyUrl`. It names the likely
 * mistake, a personal /in/ profile pasted here, because candidates open this
 * link as their check that the employer is real.
 */
const WEBSITE_INVALID_MESSAGE =
  "Use the company's own site, or its linkedin.com/company/… page. Your personal profile goes in the LinkedIn field.";

type ReferrerForm = {
  displayName: string;
  company: string;
  companyWebsite: string;
  companyLocation: string;
  title: string;
  linkedin: string;
  bio: string;
  openToRefer: boolean;
};

function Field({
  label,
  hint,
  invalid = false,
  style,
  children,
}: {
  label: string;
  hint?: string;
  /** Recolours the hint as an error. The words carry it too, so colour is never the only signal. */
  invalid?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  // Tokens, not #111827 / #6b7280: this panel mounts inside the THEMED profile
  // hub, so a hardcoded colour is a light-mode label on a dark page.
  return (
    <label style={{ display: "grid", gap: 6, minWidth: 0, ...style }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>{label}</span>
      {children}
      {hint ? (
        <span style={{ fontSize: 12, color: invalid ? "var(--red-ink)" : "var(--muted)", lineHeight: 1.4 }}>{hint}</span>
      ) : null}
    </label>
  );
}

function ReferrerFields({
  form,
  onChange,
}: {
  form: ReferrerForm;
  onChange: (next: ReferrerForm) => void;
}) {
  const websiteInvalid = form.companyWebsite.trim().length > 0 && !isUsableCompanyUrl(form.companyWebsite);
  return (
    <>
      <Field label="Your name at work">
        <input
          aria-label="Your name at work"
          placeholder="e.g. Jordan Lee"
          maxLength={REFERRER_LIMITS.name}
          value={form.displayName}
          onChange={(e) => onChange({ ...form, displayName: e.target.value })}
          style={fieldStyle}
        />
      </Field>
      <Field label="Company name">
        <input
          aria-label="Company name"
          placeholder="e.g. Stripe"
          maxLength={REFERRER_LIMITS.company}
          value={form.company}
          onChange={(e) => onChange({ ...form, company: e.target.value })}
          style={fieldStyle}
        />
      </Field>
      <Field
        label="Company website"
        hint={websiteInvalid ? WEBSITE_INVALID_MESSAGE : "Homepage or careers page. Candidates see this on /refer."}
        invalid={websiteInvalid}
      >
        <input
          aria-label="Company website"
          placeholder="https://stripe.com"
          maxLength={REFERRER_LIMITS.url}
          value={form.companyWebsite}
          onChange={(e) => onChange({ ...form, companyWebsite: e.target.value })}
          style={fieldStyle}
          required
        />
      </Field>
      <Field
        label="Company location"
        hint="City and region, or Remote. Where this desk hires from."
      >
        <input
          aria-label="Company location"
          placeholder="e.g. San Francisco, CA"
          maxLength={REFERRER_LIMITS.location}
          value={form.companyLocation}
          onChange={(e) => onChange({ ...form, companyLocation: e.target.value })}
          style={fieldStyle}
          required
        />
      </Field>
      <Field label="Your job title">
        <input
          aria-label="Your job title"
          placeholder="e.g. Software Engineer"
          maxLength={REFERRER_LIMITS.title}
          value={form.title}
          onChange={(e) => onChange({ ...form, title: e.target.value })}
          style={fieldStyle}
        />
      </Field>
      <Field label="LinkedIn profile (optional)">
        <input
          aria-label="LinkedIn profile (optional)"
          placeholder="https://linkedin.com/in/your-name"
          maxLength={REFERRER_LIMITS.url}
          value={form.linkedin}
          onChange={(e) => onChange({ ...form, linkedin: e.target.value })}
          style={fieldStyle}
        />
      </Field>
      <Field
        label="Roles you can refer for"
        hint="Short list helps candidates decide whether to ask you."
        style={{ gridColumn: "1 / -1" }}
      >
        <input
          aria-label="Roles you can refer for"
          placeholder="e.g. Backend, new grad, intern"
          maxLength={REFERRER_LIMITS.bio}
          value={form.bio}
          onChange={(e) => onChange({ ...form, bio: e.target.value })}
          style={fieldStyle}
        />
      </Field>
    </>
  );
}

function GhostButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: "1px solid var(--border)",
        background: "var(--surface)",
        color: "var(--accent-ink)",
        borderRadius: 12,
        padding: "12px 16px",
        fontWeight: 800,
        fontSize: 14,
        cursor: disabled ? "not-allowed" : "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  );
}

export function CompanyReferrerPanel({
  displayName,
  title,
  linkedin,
}: {
  displayName: string;
  title: string;
  linkedin: string;
}) {
  const [profile, setProfile] = useState<CompanyReferrer | null>(null);
  const [requests, setRequests] = useState<CompanyReferralRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    title: string;
    description: string;
    variant: "success" | "error" | "info" | "warning";
  } | null>(null);
  const [form, setForm] = useState<ReferrerForm>({
    displayName,
    company: "",
    companyWebsite: "",
    companyLocation: "",
    title,
    linkedin,
    bio: "",
    openToRefer: true,
  });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = await fetchMyReferrerProfile();
      if (cancelled) return;
      setProfile(next);
      if (next) {
        setForm({
          displayName: next.displayName,
          company: next.company,
          companyWebsite: next.companyWebsite ?? "",
          companyLocation: next.companyLocation ?? "",
          title: next.title,
          linkedin: next.linkedin ?? "",
          bio: next.bio ?? "",
          openToRefer: next.openToRefer,
        });
        const loaded = await fetchMyReferralRequests(next.id);
        if (loaded) setRequests(loaded);
      } else {
        setForm((prev) => ({
          ...prev,
          displayName: displayName || prev.displayName,
          title: title || prev.title,
          linkedin: linkedin || prev.linkedin,
        }));
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [displayName, linkedin, title]);

  useEffect(() => {
    setReferralInboxOpen(true);
    return () => setReferralInboxOpen(false);
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    void persistLastSeenReferral();
  }, [profile?.id]);

  useEffect(() => {
    if (!profile?.id) return;
    return onReferralInboxRefresh(() => {
      void fetchMyReferralRequests(profile.id).then((loaded) => {
        if (loaded) setRequests(loaded);
      });
    });
  }, [profile?.id]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const onSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    const creating = !profile;
    if (!form.companyLocation.trim() || !isUsableCompanyUrl(form.companyWebsite)) {
      const message = form.companyWebsite.trim() && !isUsableCompanyUrl(form.companyWebsite)
        ? WEBSITE_INVALID_MESSAGE
        : REFERRER_PROFILE_REQUIRED;
      setSaving(false);
      setError(message);
      setToast({ title: "Could not save", description: message, variant: "error" });
      return;
    }
    const saved = await upsertMyReferrerProfile(form);
    setSaving(false);
    if (!saved) {
      // The website is named when IT is what failed: the generic line lists five
      // fields, and the likeliest mistake is pasting a personal /in/ profile
      // into the website box, which that line gives no way to discover.
      const message = !isUsableCompanyUrl(form.companyWebsite)
        ? WEBSITE_INVALID_MESSAGE
        : REFERRER_PROFILE_REQUIRED;
      setError(message);
      setToast({ title: "Could not save", description: message, variant: "error" });
      return;
    }
    setProfile(saved);
    setToast(creating
      ? { title: "You're signed up to refer", description: "Your referral link is ready to share.", variant: "success" }
      : { title: "Profile saved", description: "Your referrer details are updated.", variant: "success" });
  }, [form, profile]);

  const onToggleOpen = useCallback(async () => {
    if (!profile) return;
    setPausing(true);
    setError(null);
    const nextOpen = !profile.openToRefer;
    const saved = await upsertMyReferrerProfile({
      displayName: profile.displayName,
      company: profile.company,
      title: profile.title,
      companyLocation: profile.companyLocation ?? form.companyLocation,
      companyWebsite: profile.companyWebsite ?? form.companyWebsite,
      linkedin: profile.linkedin ?? "",
      // ⚠️ Carry the stored value through. Pausing a desk must not have to
      // re-validate a field the user is not editing — omitting it would make
      // the now-required check reject the toggle.
      bio: profile.bio ?? "",
      openToRefer: nextOpen,
    });
    setPausing(false);
    if (!saved) {
      const message = !profile.companyWebsite || !profile.companyLocation
        ? "Add a company website and location, then save, before you can pause or reopen."
        : "Could not update request availability.";
      setError(message);
      setToast({ title: "Could not update", description: message, variant: "error" });
      return;
    }
    setForm((prev) => ({ ...prev, openToRefer: nextOpen }));
    setProfile(saved);
    setToast(nextOpen
      ? { title: "Requests are open", description: "People can ask you for a referral again.", variant: "success" }
      : { title: "Requests paused", description: "Your link will not accept requests until you reopen it.", variant: "success" });
  }, [form.companyLocation, form.companyWebsite, profile]);

  const shareUrl = profile
    ? `${typeof window !== "undefined" ? window.location.origin : ""}${referrerPublicPath(profile.slug)}`
    : "";

  const onCopy = useCallback(async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy the link. Copy it from the field instead.");
    }
  }, [shareUrl]);

  const removeRequest = useCallback(async (row: CompanyReferralRequest) => {
    setRequests((prev) => prev.filter((item) => item.id !== row.id));
    const ok = await deleteReferralRequest(row.id);
    if (!ok) {
      setRequests((prev) => [row, ...prev]);
      setError("Could not remove that request.");
    }
  }, []);

  const incoming = useMemo(() => requests.filter((row) => row.source === "request"), [requests]);
  const month = useMemo(() => referralRequestPipeline(referralRequestsThisMonth(requests)), [requests]);
  const openCount = useMemo(() => openRequestCount(requests), [requests]);
  const shownName = profile?.displayName || form.displayName || displayName || "Your profile";

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <style>{`
        @media (max-width: 900px) {
          .refer-desk-grid { grid-template-columns: 1fr !important; }
          .refer-desk-top { grid-template-columns: 1fr !important; }
          .refer-desk-stack { flex-direction: column; }
        }
      `}</style>

      <Card>
        <div style={{ padding: 26, display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 18, alignItems: "center" }} className="refer-desk-top">
          <Avatar name={shownName} />
          <div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ fontSize: 20, fontWeight: 800 }}>
                <ReferrerName name={shownName} count={profile ? (profile.referredCount ?? 0) : null} />
              </div>
              {loading ? (
                <Pill>Loading</Pill>
              ) : profile ? (
                <Pill tone={profile.openToRefer ? "green" : "neutral"}>{profile.openToRefer ? "Open" : "Paused"}</Pill>
              ) : (
                <Pill>Not signed up</Pill>
              )}
            </div>
            <div style={{ marginTop: 6, color: "var(--muted)", fontSize: 14 }}>
              {loading
                ? "Loading your referrer profile..."
                : profile
                  ? [
                      `${profile.title} at ${profile.company}`,
                      profile.companyLocation,
                    ].filter(Boolean).join(" · ")
                  : "Not signed up as a referrer yet"}
            </div>
            {profile?.companyWebsite ? (
              <a
                href={profile.companyWebsite}
                target="_blank"
                rel="noreferrer"
                style={{ display: "inline-block", marginTop: 4, fontSize: 13, fontWeight: 700, color: "var(--accent-ink)", textDecoration: "none" }}
              >
                Company website
              </a>
            ) : null}
            {profile?.bio ? (
              <div style={{ marginTop: 6, fontSize: 13, color: "var(--muted)" }}>Can refer for {profile.bio}</div>
            ) : null}
          </div>
          {profile ? (
            <GhostButton onClick={() => void onToggleOpen()} disabled={pausing}>
              {pausing ? "Saving..." : profile.openToRefer ? "Pause requests" : "Open requests"}
            </GhostButton>
          ) : null}
        </div>
      </Card>

      {loading ? null : profile ? (
        <>
          <Card>
            <div style={{ padding: 22 }}>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>Your referral link</div>
              <div style={{ display: "flex", gap: 10 }} className="refer-desk-stack">
                <input readOnly value={shareUrl} aria-label="Referral link" style={{ ...fieldStyle, flex: 1 }} />
                <PrimaryButton onClick={() => void onCopy()}>{copied ? "Copied" : "Copy link"}</PrimaryButton>
              </div>
              <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--dim)" }}>
                Share this privately. Candidates land on a one-page ask form, not your full profile.
              </p>
            </div>
          </Card>

          <Card>
            <div style={{ padding: 22, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="refer-desk-grid">
              <div style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: 14, fontWeight: 800 }}>Referrer profile</div>
                <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted)" }}>One company per account. Update this if you change jobs. The public link stays the same.</p>
              </div>
              <ReferrerFields form={form} onChange={setForm} />
              <div style={{ gridColumn: "1 / -1" }}>
                <PrimaryButton onClick={() => void onSave()} disabled={saving}>
                  {saving ? "Saving..." : "Save referrer profile"}
                </PrimaryButton>
              </div>
            </div>
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: "1.15fr 0.85fr", gap: 18 }} className="refer-desk-grid">
            <Card>
              <div style={{ padding: "22px 22px 8px", display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800 }}>Incoming requests</div>
                  <div style={{ marginTop: 4, fontSize: 14, color: "var(--muted)" }}>
                    People asking you to refer them at {profile.company}.
                  </div>
                </div>
                <Pill tone={openCount > 0 ? "amber" : "neutral"}>{openCount} open</Pill>
              </div>
              <div style={{ padding: 22, display: "grid", gap: 12 }}>
                {incoming.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>No requests yet. Share your link to start receiving them.</p>
                ) : incoming.map((row) => (
                  <RequestCard
                    key={row.id}
                    row={row}
                    referrerName={shownName}
                    referrerTitle={profile?.title ?? ""}
                    referrerCompany={profile?.company ?? ""}
                    onStatus={async (status) => {
                      const previous = row.status;
                      setRequests((prev) => prev.map((item) => (item.id === row.id ? { ...item, status } : item)));
                      const ok = await updateReferralRequestStatus(row.id, status);
                      if (!ok) {
                        setRequests((prev) => prev.map((item) => (item.id === row.id ? { ...item, status: previous } : item)));
                        setError("Could not update that request status.");
                        setToast({
                          title: "Could not update",
                          description: "That request is back where it was. Try again.",
                          variant: "error",
                        });
                        return;
                      }
                      // Confirm the outcome that matters and, on the one status
                      // that pays, say what it paid.
                      if (status === "referred") {
                        setToast({
                          title: `${row.candidateName || "Candidate"} marked as referred`,
                          description: `${REFERRAL_REWARD_DAYS.referred} Pro days on the way. If they report an interview, that becomes ${REFERRAL_REWARD_DAYS.interview}.`,
                          variant: "success",
                        });
                      } else if (status === "declined") {
                        setToast({
                          title: "Request declined",
                          description: `${row.candidateName || "They"} will see that you passed on this one.`,
                          variant: "info",
                        });
                      }
                    }}
                    onRemove={() => void removeRequest(row)}
                  />
                ))}
              </div>
            </Card>

            <div style={{ display: "grid", gap: 18 }}>
              <Card>
                <div style={{ padding: 22 }}>
                  <div style={{ fontSize: 17, fontWeight: 800 }}>This month</div>
                  <div style={{ display: "flex", marginTop: 18 }}>
                    <div style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ fontSize: 32, fontWeight: 800 }}>{month.requested + month.reviewing}</div>
                      <div style={{ fontSize: 13, color: "var(--muted)" }}>Requested</div>
                    </div>
                    <div style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ fontSize: 32, fontWeight: 800, color: "var(--accent-ink)" }}>{month.referred}</div>
                      <div style={{ fontSize: 13, color: "var(--muted)" }}>Referred</div>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </>
      ) : (
        <Card>
          <div style={{ padding: "28px 28px 22px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", alignSelf: "flex-start", background: "var(--accent-bg)", color: "var(--accent-ink)", borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700 }}>I can refer</span>
            <h2 style={{ margin: "10px 0 0", fontSize: 28, fontWeight: 800, letterSpacing: -0.8 }}>Sign up to refer candidates at your company</h2>
            <p style={{ margin: "10px 0 0", maxWidth: 560, color: "var(--muted)", lineHeight: 1.6 }}>
              Publish that you work there. Share a private link. People can ask you for a referral, and you decide who to submit.
            </p>
          </div>
          <div style={{ padding: "0 28px 28px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="refer-desk-grid">
            <ReferrerFields form={form} onChange={setForm} />
            <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <PrimaryButton onClick={() => void onSave()} disabled={saving}>
                {saving ? "Saving..." : "Sign up as a referrer"}
              </PrimaryButton>
              <Link href="/refer" style={{ color: "var(--accent-ink)", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
                Find employees who can refer
              </Link>
            </div>
          </div>
        </Card>
      )}

      <SentReferralsCard />
      <ReferralRewardsCard requests={requests} />
      <ReferralNotifyCard />

      {/* --red-ink, not #dc2626: this panel mounts inside the THEMED profile hub,
          so a hardcoded red is the light-mode-card-on-a-dark-page defect that
          made this whole feature render identically in both themes. */}
      {error ? <p role="alert" style={{ margin: 0, color: "var(--red-ink)", fontSize: 13 }}>{error}</p> : null}
      {toast ? (
        <FeedbackToastCard
          title={toast.title}
          description={toast.description}
          variant={toast.variant}
          role={toast.variant === "error" ? "alert" : "status"}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </div>
  );
}

function RequestCard({
  row,
  onStatus,
  onRemove,
  referrerName,
  referrerTitle,
  referrerCompany,
}: {
  row: CompanyReferralRequest;
  onStatus: (status: ReferralRequestStatus) => void | Promise<void>;
  onRemove: () => void | Promise<void>;
  referrerName: string;
  referrerTitle: string;
  referrerCompany: string;
}) {
  const [resumeError, setResumeError] = useState<string | null>(null);
  const linkedinHref = safeHttpUrl(row.candidateLinkedin);
  const openResume = async () => {
    if (!row.resumePdfPath) return;
    setResumeError(null);
    const result = await openReferralResumePdf(row.resumePdfPath);
    if (!result.ok) setResumeError(result.error);
  };
  const metaBits = [
    row.role,
    row.candidateEmail,
    row.candidatePhone,
    row.candidateYearsExperience != null ? `${row.candidateYearsExperience} yr exp` : null,
  ].filter(Boolean);
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 14, padding: 16, background: "var(--surface2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div>
          <div style={{ fontWeight: 800 }}>{row.candidateName}</div>
          {row.candidateHeadline ? (
            <div style={{ marginTop: 2, fontSize: 13, color: "var(--text)", fontWeight: 600 }}>{row.candidateHeadline}</div>
          ) : null}
          <div style={{ marginTop: 3, fontSize: 13, color: "var(--muted)" }}>
            {metaBits.join(" · ")}
          </div>
        </div>
        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
          {row.lastNudgedAt ? <Pill tone="amber">{(row.nudgeCount ?? 0) > 1 ? `Nudged ${row.nudgeCount}` : "Nudged"}</Pill> : null}
          <Pill tone={REFERRAL_REQUEST_STATUS_TONES[row.status]}>{REFERRAL_REQUEST_STATUS_LABELS[row.status]}</Pill>
        </span>
      </div>
      {row.notes ? <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--muted)", lineHeight: 1.55 }}>{row.notes}</p> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10 }}>
        <Link href={referralCandidatePath(row.id)} style={{ color: "var(--accent)", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
          View profile
        </Link>
        {linkedinHref ? (
          <a href={linkedinHref} target="_blank" rel="noreferrer" style={{ color: "var(--accent)", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
            LinkedIn
          </a>
        ) : null}
        {row.resumePdfPath ? (
          <button
            type="button"
            onClick={() => void openResume()}
            style={{ border: "none", background: "none", color: "var(--accent)", fontWeight: 700, fontSize: 13, cursor: "pointer", padding: 0 }}
          >
            Open resume PDF
          </button>
        ) : null}
        <NoteButton
          row={row}
          referrerName={referrerName}
          referrerTitle={referrerTitle}
          referrerCompany={referrerCompany}
        />
      </div>
      {resumeError ? <p role="alert" style={{ margin: "8px 0 0", color: "var(--red-ink)", fontSize: 13 }}>{resumeError}</p> : null}
      <DecisionRow row={row} onStatus={onStatus} />
      <RemoveRequestButton onRemove={onRemove} />
    </div>
  );
}

/**
 * The decision on a referral request.
 *
 * This replaced a bare `<select>` whose `<label>` wrapper held NO text, so the
 * only thing naming it was an `aria-label`. A sighted referrer saw a dropdown
 * showing the CURRENT status, with a Pill showing that same word a few lines
 * above, and nothing on the card reading as an action: the four links beside it
 * (View profile, LinkedIn, Open resume PDF, Copy referral note) are all ways to
 * INSPECT the candidate. Field report was that people could not tell where to
 * click to approve, which is exactly what you would expect from a card carrying
 * zero verbs.
 *
 * ⚠️ EVERY TRANSITION THE SELECT ALLOWED IS STILL REACHABLE. A select offers
 * any status from any status, so a referrer who mis-clicked could correct it.
 * Buttons that only move forward would be a quiet capability loss, which is why
 * a settled row reveals the same choices behind "Change" rather than going
 * read-only.
 *
 * ⚠️ Replacing the select with buttons also dissolves a second defect rather
 * than fixing it: at 14px the select tripped iOS into zooming the whole page
 * when it took focus. That applies to focused form controls, not to buttons, so
 * the 16px floor is no longer the binding constraint here. The 44px minimum
 * still is, and is set explicitly below.
 */
function DecisionRow({
  row,
  onStatus,
}: {
  row: CompanyReferralRequest;
  onStatus: (status: ReferralRequestStatus) => void | Promise<void>;
}) {
  const settled = row.status === "referred" || row.status === "declined";
  const [changing, setChanging] = useState(false);
  const choosing = !settled || changing;

  const choose = (next: ReferralRequestStatus) => {
    setChanging(false);
    void onStatus(next);
  };

  if (!choosing) {
    return (
      <div style={decisionRowStyle}>
        {/*
          States the outcome rather than repeating the status Pill in the header.
          "You referred this candidate" is a different sentence from a badge
          reading "Referred"; printing the badge twice would be the redundant
          severity DESIGN.md §3b warns about.
        */}
        <span style={{ fontSize: 13, color: "var(--muted)" }}>
          {row.status === "referred"
            ? "You referred this candidate."
            : "You declined this request."}
        </span>
        <button
          type="button"
          onClick={() => setChanging(true)}
          aria-label={`Change your decision on ${row.candidateName}`}
          style={quietDecisionButtonStyle}
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div style={decisionRowStyle}>
      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Your decision</span>
      {/*
        One primary, per DESIGN.md §3b. Referring is the action the desk exists
        for; reviewing and declining are the quieter paths beside it.
      */}
      <button
        type="button"
        onClick={() => choose("referred")}
        aria-label={`Refer ${row.candidateName}`}
        style={primaryDecisionButtonStyle}
      >
        Refer this candidate
      </button>
      {row.status === "requested" ? (
        <button
          type="button"
          onClick={() => choose("reviewing")}
          aria-label={`Mark ${row.candidateName} as reviewing`}
          style={secondaryDecisionButtonStyle}
        >
          Still reviewing
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => choose("declined")}
        aria-label={`Decline ${row.candidateName}`}
        style={quietDecisionButtonStyle}
      >
        Decline
      </button>
    </div>
  );
}

const decisionRowStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 8,
  marginTop: 12,
  paddingTop: 12,
  borderTop: "1px solid var(--border)",
};

/** 44px is the hit-area floor this repo sets on MUI Button/MenuItem; these are
 *  hand-rolled, so it is set here rather than inherited. */
const baseDecisionButtonStyle: CSSProperties = {
  minHeight: 44,
  padding: "0 16px",
  borderRadius: 10,
  fontSize: 14,
  fontWeight: 700,
  fontFamily: "inherit",
  cursor: "pointer",
};

// ⚠️ --on-fill, never #fff: white on --accent measures 2.53:1 in dark mode.
const primaryDecisionButtonStyle: CSSProperties = {
  ...baseDecisionButtonStyle,
  border: "1px solid var(--accent)",
  background: "var(--accent)",
  color: "var(--on-fill)",
};

const secondaryDecisionButtonStyle: CSSProperties = {
  ...baseDecisionButtonStyle,
  border: "1px solid var(--border)",
  background: "var(--surface)",
  color: "var(--text)",
};

const quietDecisionButtonStyle: CSSProperties = {
  ...baseDecisionButtonStyle,
  border: "1px solid transparent",
  background: "none",
  color: "var(--muted)",
};

function RemoveRequestButton({ onRemove }: { onRemove: () => void | Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        style={{ marginTop: 8, border: "none", background: "none", color: "var(--dim)", fontWeight: 700, cursor: "pointer", padding: 0 }}
      >
        Remove
      </button>
    );
  }
  return (
    <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
      <button
        type="button"
        onClick={() => { setConfirming(false); void onRemove(); }}
        style={{ border: "none", background: "none", color: "var(--red-ink)", fontWeight: 800, cursor: "pointer", padding: 0 }}
      >
        Confirm remove
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        style={{ border: "none", background: "none", color: "var(--muted)", fontWeight: 700, cursor: "pointer", padding: 0 }}
      >
        Keep
      </button>
    </div>
  );
}
