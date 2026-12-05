"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useSignInDialog } from "@/components/SignInDialog";
import { followCompany, followOutcomeMessage, type FollowOutcome } from "@/lib/deskAlerts";
import { FS, LH } from "@/lib/typography";

/**
 * "Tell me when someone at X can refer me", shown where the directory has no
 * one open at a company. One click writes a follow; migration 075's trigger
 * then emails the person once when a desk opens there, and the bell lists it.
 *
 * Signed out, the click opens the sign-in dialog; the follow needs an account
 * to send the email to.
 */
export function FollowCompany({ company }: { company: string }) {
  const name = company.trim();
  const { openSignIn } = useSignInDialog();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ company: string; result: FollowOutcome } | null>(null);

  if (!name) return null;
  // A result is about the company it was for; typing another name starts over.
  const result = outcome && outcome.company === name ? outcome.result : null;
  const message = result ? followOutcomeMessage(result, name) : null;
  const done = result === "followed" || result === "already";

  const onClick = async () => {
    setBusy(true);
    try {
      const next = await followCompany(name);
      if (next === "sign_in") {
        setOutcome(null);
        openSignIn({ ask: "referral_follow" });
        return;
      }
      setOutcome({ company: name, result: next });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {done ? null : (
        <Button
          type="button"
          variant="outlined"
          onClick={() => void onClick()}
          disabled={busy}
          sx={{ minHeight: 44, textTransform: "none", fontSize: FS.body }}
        >
          {busy ? "Saving..." : `Tell me when someone at ${name} can refer me`}
        </Button>
      )}
      {message ? (
        <Typography
          role="status"
          sx={{ mt: done ? 0 : 1, fontSize: FS.body, lineHeight: LH.normal, color: done ? "var(--text)" : "var(--muted)", maxWidth: "65ch" }}
        >
          {message}
        </Typography>
      ) : null}
    </Box>
  );
}
