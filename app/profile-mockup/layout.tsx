import type { Metadata } from "next";
import type { ReactNode } from "react";

// A design-reference mockup, not a real app surface — it shows a pricing
// concept ("Free forever") that stopped being true once Pro shipped. The page
// itself is a Client Component so it cannot export `metadata`; this sibling
// layout is the only way to keep it out of search without editing the
// historical mockup content.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function ProfileMockupLayout({ children }: { children: ReactNode }) {
  return children;
}
