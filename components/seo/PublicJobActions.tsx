"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useSignInDialog } from "@/components/SignInDialog";
import JobApplyLink from "@/components/jobs/JobApplyLink";
import type { ApplyJob } from "@/components/jobs/ApplyPrompt";
import type { SignInAskKey } from "@/components/auth/signInAsk";
import { useReaderSignedIn } from "@/hooks/useReaderSignedIn";
import { stashAnalyzeJd } from "@/lib/anonScan";

/**
 * The interactive parts of the public job page (`/jobs/<id>`). The page itself
 * is a server component cached for an hour, so it cannot know who is looking;
 * these read the session in the browser.
 *
 * ⚠️ THE WORDS HAVE TO LIVE IN HERE, AND THAT IS THE WHOLE POINT OF THIS FILE.
 * These components used to take their label as `children` from the server
 * component, so only the ELEMENT changed with the session (a `Link` instead of
 * a `button`) while the text never did. A signed-in reader with a résumé on
 * file was shown "Upload your résumé" and a button reading "Sign in to view
 * contacts" that did not, in fact, need them to sign in. It behaved correctly
 * and said the opposite, which reads as broken.
 *
 * ⚠️ THE SIGNED-OUT COPY IS THE DEFAULT ON PURPOSE. `signedIn` is `null` until
 * the lookup answers, and this page exists for search traffic: the server HTML
 * is what Google and a first-time visitor get, so the unknown state renders the
 * signed-out pitch and specialises once the session is known. A signed-in
 * reader sees a brief swap; the alternative is shipping a page whose HTML
 * promises nothing to the visitor it was built for.
 */

/** Apply, with the résumé-check popup for a signed-out visitor. */
export function PublicApplyLink({
  job,
  className,
  style,
  children,
}: {
  job: ApplyJob;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const signedIn = useReaderSignedIn();
  return (
    <JobApplyLink job={job} place="job_page" signedIn={signedIn} className={className} style={style}>
      {children}
    </JobApplyLink>
  );
}

/**
 * A line of copy that differs by who is reading. `signedIn` may be null to say
 * "this sentence is only for a visitor without an account" — a pitch for the
 * free tier is noise to somebody already on it.
 */
export function ReaderText({
  signedOut,
  signedIn,
  style,
}: {
  signedOut: ReactNode;
  signedIn?: ReactNode | null;
  style?: CSSProperties;
}) {
  const isSignedIn = useReaderSignedIn() === true;
  const text = isSignedIn ? (signedIn ?? null) : signedOut;
  if (text === null || text === undefined) return null;
  return <p style={style}>{text}</p>;
}

/**
 * Match this posting against the reader's résumé.
 *
 * Signed out, that means uploading one, so this is a real link to Analyze that
 * works with scripts off and carries the posting's text across when they are
 * on. Signed in, the résumé is already on file and the in-app job view ranks
 * against it, so asking for an upload is asking for work already done.
 */
export function MatchResumeAction({
  jd,
  inAppHref,
  className,
  style,
}: {
  jd: string;
  inAppHref: string;
  className?: string;
  style?: CSSProperties;
}) {
  const signedIn = useReaderSignedIn() === true;
  if (signedIn) {
    return (
      <Link href={inAppHref} className={className} style={style}>
        Match your résumé
      </Link>
    );
  }
  return (
    <Link href="/?view=analyze" className={className} style={style} onClick={() => stashAnalyzeJd(jd)}>
      Upload your résumé
    </Link>
  );
}

/**
 * An action that needs an account. Signed out (or not known yet), it opens the
 * sign-in dialog with copy for this action; signed in, it is a link to where
 * the action lives in the app — and says so, rather than still asking someone
 * to sign in who already has.
 */
export function AccountAction({
  ask,
  signedInHref,
  signedInLabel,
  className,
  style,
  children,
}: {
  ask: SignInAskKey;
  signedInHref: string;
  /** Defaults to `children`, for actions whose label is true either way. */
  signedInLabel?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const signedIn = useReaderSignedIn();
  const { openSignIn } = useSignInDialog();
  if (signedIn === true) {
    return (
      <Link href={signedInHref} className={className} style={style}>
        {signedInLabel ?? children}
      </Link>
    );
  }
  return (
    <button type="button" className={className} style={style} onClick={() => openSignIn({ ask })}>
      {children}
    </button>
  );
}
