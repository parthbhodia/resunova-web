"use client";

import { useEffect } from "react";
import { recordJobView, shouldRecordJobView } from "@/lib/jobViews";

/**
 * Counts one view of a public job page. Renders nothing and can never fail the
 * page: the job page is cached server HTML, so the count has to happen here,
 * in the reader's browser.
 */
export default function JobViewRecorder({ postingId }: { postingId: string }) {
  useEffect(() => {
    if (shouldRecordJobView(postingId)) void recordJobView(postingId);
  }, [postingId]);
  return null;
}
