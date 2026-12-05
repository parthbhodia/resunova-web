"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FeedbackToastCard } from "@/components/FeedbackToastCard";
import { fetchLiveAnnouncements } from "@/lib/announcements";
import { deskAlertItems, fetchMyDeskFollows, fetchNewOpenDesks } from "@/lib/deskAlerts";
import { fetchMyReferralRequests, fetchMyReferrerProfile, fetchMySentReferralRequests,
  type CompanyReferralRequest } from "@/lib/companyReferrers";
import {
  REFERRAL_INBOX_POLL_MS,
  isReferralInboxOpen,
  loadNoticeState,
  notificationFeed,
  type ReferralOutcome,
  onRewardsSeen,
  outcomeToastForUnseen,
  pendingProductNotice,
  pendingToastNotice,
  persistDismissedNotice,
  readToastedNoticeIds,
  rememberToastedNotice,
  persistLastSeenReferral,
  persistLastSeenSentReferral,
  publishNotificationFeed,
  publishReferralAlerts,
  readLastSeenReferralAt,
  readLastSeenSentReferralAt,
  readToastedReferralIds,
  readToastedSentReferralIds,
  readToastedRewardIds,
  referralToastForUnread,
  rememberToastedReferralIds,
  rememberToastedRewardIds,
  rememberToastedSentReferralIds,
  requestReferralInboxRefresh,
  requestSentReferralRefresh,
  rewardFeed,
  rewardNotificationId,
  subscribeReferralAlerts,
  subscribeSentReferralSeen,
  unreadReferralRequests,
  unseenReferralOutcomes,
  type AppNotification,
  type ProductNotice,
} from "@/lib/productNotices";
import { fetchMyReferralRewards, rewardToastCopy } from "@/lib/referralRewards";
import { getSupabaseClient } from "@/lib/supabase";
import { NOTICE_SHOWN_SESSION_KEY } from "@/lib/releaseNotes";

type ToastCopy = { title: string; description: string };

/**
 * Shell-level notices. What's new stays until dismissed. A referral toast
 * auto-hides; the Referrals tab keeps the unread count until the inbox opens.
 */
export function ProductNoticesHost() {
  const router = useRouter();
  const [notice, setNotice] = useState<ProductNotice | null>(null);
  // ⚠️ TWO STATES, DELIBERATELY. `notice` is what the BELL carries; `toastNotice`
  // is what may interrupt. They were one value, so closing the toast emptied the
  // inbox. See lib/productNotices.ts::readToastedNoticeIds.
  const [toastNotice, setToastNotice] = useState<ProductNotice | null>(null);
  const [toast, setToast] = useState<ToastCopy | null>(null);
  const [outcome, setOutcome] = useState<ToastCopy | null>(null);
  // Rows, not counts: the bell names the step each referral reached, and a
  // count cannot say which one. Lengths are what the badge used to read.
  const [inboxRows, setInboxRows] = useState<CompanyReferralRequest[]>([]);
  const [inboxCompany, setInboxCompany] = useState("");
  const [inboxLastSeen, setInboxLastSeen] = useState<string | null>(null);
  const [outcomeRows, setOutcomeRows] = useState<ReferralOutcome[]>([]);
  const [reward, setReward] = useState<ToastCopy | null>(null);
  const [rewardSummary, setRewardSummary] = useState({ count: 0, days: 0 });
  // Referral desks that opened recently. Read once per sign-in, not polled:
  // desks open a few times a month, and the email covers a followed company.
  const [deskItems, setDeskItems] = useState<AppNotification[]>([]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!outcome) return;
    const timer = window.setTimeout(() => setOutcome(null), 6000);
    return () => window.clearTimeout(timer);
  }, [outcome]);

  useEffect(() => {
    if (!reward) return;
    const timer = window.setTimeout(() => setReward(null), 8000);
    return () => window.clearTimeout(timer);
  }, [reward]);

  useEffect(() => subscribeReferralAlerts((snap) => {
    if (snap.unread === 0) {
      setToast(null);
      setInboxRows([]);
    }
  }), []);

  useEffect(() => subscribeSentReferralSeen(() => {
    setOutcome(null);
    setOutcomeRows([]);
  }), []);

  useEffect(() => {
    publishNotificationFeed(notificationFeed({
      notice, inboxRows, inboxCompany, inboxLastSeenAt: inboxLastSeen, outcomeRows,
      rewardUnread: rewardSummary.count,
      rewardDays: rewardSummary.days,
      deskItems,
    }));
  }, [notice, inboxRows, inboxCompany, inboxLastSeen, outcomeRows, rewardSummary, deskItems]);

  useEffect(() => () => {
    publishNotificationFeed(notificationFeed({ notice: null }));
  }, []);

  // One popup at a time: the What's new upgrade prompt stays away for the
  // rest of a session that showed an announcement card (lib/releaseNotes.ts).
  useEffect(() => {
    if (!notice) return;
    try {
      window.sessionStorage.setItem(NOTICE_SHOWN_SESSION_KEY, "1");
    } catch {
      /* storage blocked: the prompt only checks for open dialogs then */
    }
  }, [notice]);

  useEffect(() => {
    const onDismiss = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      // Dismissing from the BELL removes it everywhere; that is a decision
      // about the item, not about being interrupted.
      setNotice((current) => (current?.id === id ? null : current));
      setToastNotice((current) => (current?.id === id ? null : current));
      setDeskItems((current) => current.filter((item) => item.id !== id));
    };
    window.addEventListener("rn:dismiss-notice", onDismiss);
    return () => window.removeEventListener("rn:dismiss-notice", onDismiss);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let generation = 0;
    let poll: number | undefined;
    const channels: Array<{ unsubscribe?: () => void }> = [];
    const stops: Array<() => void> = [];
    const supabase = getSupabaseClient();

    const stopWatch = () => {
      if (poll) window.clearInterval(poll);
      poll = undefined;
      while (stops.length) stops.pop()?.();
      while (channels.length) {
        const channel = channels.pop();
        if (channel) void supabase.removeChannel(channel as never);
      }
    };

    const start = async () => {
      const gen = ++generation;
      stopWatch();
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;
      if (!userId || cancelled || gen !== generation) return;
      const state = await loadNoticeState();
      if (cancelled || gen !== generation) return;
      // Announcements written in the admin dashboard. Any failure is an empty
      // list (see lib/announcements.ts), so the rest of this effect is unaffected.
      const announcements = await fetchLiveAnnouncements();
      if (cancelled || gen !== generation) return;
      const bell = pendingProductNotice(state.dismissedIds, announcements);
      setNotice(bell);
      setToastNotice(pendingToastNotice(bell, readToastedNoticeIds()));

      // Both reads fail quiet, so a missing table (before migration 075) or an
      // outage leaves the bell as it was.
      const [desks, follows] = await Promise.all([fetchNewOpenDesks(userId), fetchMyDeskFollows()]);
      if (cancelled || gen !== generation) return;
      setDeskItems(deskAlertItems({ desks, follows, dismissedIds: state.dismissedIds }));

      const profile = await fetchMyReferrerProfile();
      if (cancelled || gen !== generation) return;

      const refreshSent = async () => {
        const rows = await fetchMySentReferralRequests();
        if (cancelled || gen !== generation || rows === null) return;
        const lastSeen = readLastSeenSentReferralAt();
        if (!lastSeen) {
          setOutcomeRows([]);
          void persistLastSeenSentReferral();
          return;
        }
        const unseen = unseenReferralOutcomes(rows, lastSeen);
        // Never suppress candidate outcome toasts when the referrer inbox is
        // open. That shared flag used to hide "reviewing" updates for askers.
        const decision = outcomeToastForUnseen(unseen, readToastedSentReferralIds(), false);
        setOutcomeRows(decision.markSeen ? [] : unseen);
        if (decision.markSeen) {
          void persistLastSeenSentReferral();
          setOutcome(null);
          requestSentReferralRefresh();
          return;
        }
        if (unseen.length > 0) requestSentReferralRefresh();
        if (!decision.toast || decision.newlyToasted.length === 0) return;
        rememberToastedSentReferralIds(decision.newlyToasted);
        setOutcome(decision.toast);
      };

      const refreshInbox = async () => {
        if (!profile) {
          setInboxRows([]);
          publishReferralAlerts({ unread: 0, company: "" });
          return;
        }
        const rows = await fetchMyReferralRequests(profile.id);
        if (cancelled || gen !== generation || rows === null) return;
        const lastSeen = readLastSeenReferralAt() ?? state.lastSeenReferralAt;
        const unread = unreadReferralRequests(rows, lastSeen);
        const decision = referralToastForUnread(
          unread,
          readToastedReferralIds(),
          profile.company,
          isReferralInboxOpen(),
          lastSeen,
        );
        const unreadCount = decision.markSeen ? 0 : unread.length;
        setInboxRows(decision.markSeen ? [] : unread);
        setInboxCompany(profile.company);
        setInboxLastSeen(lastSeen);
        publishReferralAlerts({
          unread: unreadCount,
          company: profile.company,
        });
        if (decision.markSeen) {
          void persistLastSeenReferral();
          requestReferralInboxRefresh();
          setToast(null);
          return;
        }
        if (!decision.toast || decision.newlyToasted.length === 0) return;
        rememberToastedReferralIds(decision.newlyToasted);
        setToast(decision.toast);
      };

      const refreshRewards = async () => {
        // One fetch serves both: the bell count and the toast. The seen set is
        // what the bell subtracts; without it every reward ever earned stayed
        // on the badge after the card had shown it.
        const loaded = await fetchMyReferralRewards();
        if (cancelled || gen !== generation) return;
        if (!loaded.ok) return;
        const entries = loaded.data;
        const seen = new Set(readToastedRewardIds());
        let unseen = entries.filter(
          (entry) => entry.status !== "revoked" && !seen.has(rewardNotificationId(entry)),
        );
        setRewardSummary(rewardFeed(entries, readToastedRewardIds()));

        // The rewards card is on screen showing the same rows, so looking at
        // the tab acknowledges them and a toast on top would repeat the page.
        if (unseen.length > 0 && isReferralInboxOpen()) {
          rememberToastedRewardIds(unseen.map(rewardNotificationId));
          unseen = [];
          setRewardSummary(rewardFeed(entries, readToastedRewardIds()));
        }
        if (unseen.length === 0) return;
        const interview = unseen.find((entry) => entry.kind === "interview");
        const entry = interview ?? unseen[0];
        rememberToastedRewardIds([rewardNotificationId(entry)]);
        // The toast announced one row; any others stay on the badge.
        setRewardSummary(rewardFeed(entries, readToastedRewardIds()));
        setReward(rewardToastCopy(entry));
      };

      // The Rewards card marks what it rendered as seen. Refresh the badge now
      // rather than waiting for the next minute-long poll.
      stops.push(onRewardsSeen(() => {
        void refreshRewards();
      }));

      await refreshSent();
      await refreshInbox();
      await refreshRewards();
      if (cancelled || gen !== generation) return;

      const sentChannel = supabase.channel(`sent-referrals-${userId}`);
      sentChannel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "company_referral_requests",
          filter: `candidate_user_id=eq.${userId}`,
        },
        () => {
          void refreshSent();
        },
      );
      sentChannel.subscribe();
      channels.push(sentChannel);

      if (profile) {
        const inboxChannel = supabase.channel(`referral-inbox-${profile.id}`);
        inboxChannel.on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "company_referral_requests",
            filter: `referrer_id=eq.${profile.id}`,
          },
          () => {
            void refreshInbox();
          },
        );
        inboxChannel.on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "company_referral_requests",
            filter: `referrer_id=eq.${profile.id}`,
          },
          () => {
            void refreshInbox();
          },
        );
        inboxChannel.subscribe();
        channels.push(inboxChannel);
      }

      poll = window.setInterval(() => {
        void refreshSent();
        void refreshInbox();
        void refreshRewards();
      }, REFERRAL_INBOX_POLL_MS);
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session?.user) void start();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (cancelled) return;
      if (event === "SIGNED_OUT") {
        stopWatch();
        setNotice(null);
        setToast(null);
        setOutcome(null);
        setInboxRows([]);
        setOutcomeRows([]);
        setInboxCompany("");
        setReward(null);
        setRewardSummary({ count: 0, days: 0 });
        setDeskItems([]);
        publishReferralAlerts({ unread: 0, company: "" });
        return;
      }
      if (event === "SIGNED_IN") void start();
    });

    return () => {
      cancelled = true;
      stopWatch();
      subscription.unsubscribe();
    };
  }, []);

  if (!toastNotice && !toast && !outcome && !reward) return null;

  /**
   * Acting on a notice IS a dismissal: the reader clicked through, so the item
   * has done its job and should leave the inbox. Only CLOSING it is the
   * weaker "stop interrupting me" signal that dismissNotice records.
   */
  const actOnNotice = () => {
    if (!toastNotice) return;
    const id = toastNotice.id;
    setToastNotice(null);
    setNotice((current) => (current?.id === id ? null : current));
    void persistDismissedNotice(id);
  };

  const dismissNotice = () => {
    if (!toastNotice) return;
    // ⚠️ Closing the toast records that it INTERRUPTED, never that the notice
    // was dismissed. It stays in the bell until the reader dismisses it there.
    // This previously called persistDismissedNotice and emptied the inbox.
    rememberToastedNotice(toastNotice.id);
    setToastNotice(null);
  };

  return (
    <div className="fixed bottom-20 right-4 z-[80] flex w-[min(22.5rem,calc(100vw-2rem))] flex-col-reverse gap-3 md:bottom-6 md:right-6">
      {outcome ? (
        <FeedbackToastCard
          embedded
          variant="info"
          title={outcome.title}
          description={outcome.description}
          onDismiss={() => setOutcome(null)}
          primaryAction={{
            label: "View requests",
            onClick: () => {
              setOutcome(null);
              router.push("/profile?tab=referrals");
            },
          }}
        />
      ) : null}
      {toast ? (
        <FeedbackToastCard
          embedded
          variant="info"
          title={toast.title}
          description={toast.description}
          onDismiss={() => setToast(null)}
          primaryAction={{
            label: "Open inbox",
            onClick: () => {
              setToast(null);
              router.push("/profile?tab=referrals");
            },
          }}
        />
      ) : null}
      {reward ? (
        <FeedbackToastCard
          embedded
          variant="success"
          title={reward.title}
          description={reward.description}
          onDismiss={() => setReward(null)}
          primaryAction={{
            label: "View rewards",
            onClick: () => {
              setReward(null);
              router.push("/profile?tab=referrals");
            },
          }}
        />
      ) : null}
      {toastNotice ? (
        <FeedbackToastCard
          embedded
          // Not "info": that draws an ⓘ, which says "system message" and is
          // the glyph a reader has learned to dismiss. See FeedbackToastVariant.
          variant="announcement"
          title={toastNotice.title}
          description={toastNotice.body}
          onDismiss={dismissNotice}
          secondaryAction={{ label: "Dismiss", onClick: dismissNotice }}
          primaryAction={{
            label: toastNotice.cta,
            onClick: () => {
              const href = toastNotice.href;
              actOnNotice();
              router.push(href);
            },
          }}
        />
      ) : null}
    </div>
  );
}
