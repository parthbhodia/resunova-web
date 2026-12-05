import type { Metadata } from "next";
import ExtensionPage from "@/components/ExtensionPage";
import { SITE_URL } from "@/lib/brand";
import { FAQ_ITEMS } from "@/lib/extensionContent";

export const metadata: Metadata = {
  title: "Chrome Extension: Auto-Fill Job Applications",
  description:
    "Fill job applications in one click with Resunova's free Chrome extension: your details, saved answers and résumé, plus AI drafts for open questions. You submit.",
  alternates: { canonical: `${SITE_URL}/extension/` },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

export default function ExtensionRoute() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <ExtensionPage />
    </>
  );
}
