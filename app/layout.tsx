import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import AuthGate from "@/components/AuthGate";
import AnalyticsAuthEvents from "@/components/AnalyticsAuthEvents";
import AuthHostRedirect from "@/components/AuthHostRedirect";
import GoogleOneTap from "@/components/GoogleOneTap";
import { APP_VIEW_TITLES } from "@/lib/appViewTitle";
import { SignInDialogProvider } from "@/components/SignInDialog";
import localFont from "next/font/local";
import { cn } from "@/lib/utils";
import { SITE_URL as BRAND_SITE_URL } from "@/lib/brand";

// Self-hosted: the file is in the repo (app/fonts), so a build makes no network
// request for a font. next/font/google fetched from Google at build time, and
// when that fetch failed on Vercel the production deploy errored outright.
// Inter and DM Sans were also loaded here and preloaded on every page, but
// nothing read --font-inter or --font-dm-sans (the 'DM Sans' and 'Inter' names
// in CSS are literal family names, which next/font's generated family does not
// answer to), so they cost a download and did nothing; they are gone.
const geist = localFont({
  src: "./fonts/geist-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans",
  display: "swap",
});

const SITE_URL  = process.env.NEXT_PUBLIC_SITE_URL ?? BRAND_SITE_URL;
const SITE_NAME = "Resunova";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const CANONICAL_SITE_URL = SITE_URL.replace(/\/$/, "");

/** Runs before React hydrates so OAuth hash tokens survive github.io → custom domain. */
/**
 * pdf.js v5 (via react-pdf) assumes a 2024-era browser and calls URL.parse,
 * URL.canParse and Promise.withResolvers directly. On Chrome below 126 the
 * first of those is undefined, so merely OPENING My Résumés — which mounts a
 * PDF thumbnail for any résumé that has one — threw "URL.parse is not a
 * function" and took the whole view down to the crash page. Reported from the
 * field 2026-09-06: the library was dead on desktop and fine on the same
 * account on mobile, which is the version split, not the data.
 *
 * These run before any app chunk, next to the crypto.randomUUID polyfill that
 * exists for the same reason. Each shim is spec-faithful: URL.parse returns
 * null rather than throwing (that is the whole point of it over `new URL`),
 * and canParse answers a boolean. Feature-detected, so a current browser keeps
 * its own native implementations.
 */
const MODERN_API_POLYFILL_SCRIPT = `(function(){try{if(typeof URL!=="undefined"){if(typeof URL.parse!=="function"){URL.parse=function(u,b){try{return b===undefined?new URL(u):new URL(u,b)}catch(e){return null}}}if(typeof URL.canParse!=="function"){URL.canParse=function(u,b){try{b===undefined?new URL(u):new URL(u,b);return true}catch(e){return false}}}}if(typeof Promise!=="undefined"&&typeof Promise.withResolvers!=="function"){Promise.withResolvers=function(){var res,rej;var p=new Promise(function(a,b){res=a;rej=b});return{promise:p,resolve:res,reject:rej}}}}catch(e){}})();`;

const OAUTH_HOST_REDIRECT_SCRIPT = `(function(){try{var site=${JSON.stringify(CANONICAL_SITE_URL)};var base=${JSON.stringify(BASE_PATH)};var h=location.hostname;if(h==="localhost"||h==="127.0.0.1")return;if(h.indexOf(".github.io")===-1)return;var c=new URL(site).hostname;if(h===c)return;var path=location.pathname+location.search+location.hash;if(base&&path.indexOf(base)===0)path=path.slice(base.length)||"/";var target=site+path;if(target!==location.href)location.replace(target);}catch(e){}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default:  "Free AI Resume Builder — Tailor Your Resume to Any Job | Resunova",
    template: "%s · Resunova",
  },
  description:
    "Free AI resume builder for students and the job-seeking community. Create your resume, score it across 8 dimensions, tailor it to any job description, and download an ATS-friendly PDF in under a minute. Start free, upgrade anytime.",
  keywords: [
    "free resume builder",
    "free AI resume builder",
    "resume builder free",
    "create resume",
    "resume builder",
    "AI resume",
    "ATS resume",
    "job application",
    "resume tailoring",
    "tailor resume to job description",
    "match score",
    "cover letter",
    "career tools",
    "job search",
  ],
  authors: [{ name: "Resunova" }],
  creator: "Resunova",
  publisher: "Resunova",
  applicationName: SITE_NAME,
  category: "Productivity",
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "Free AI Resume Builder — Tailor Your Resume to Any Job | Resunova",
    description:
      "Start free, upgrade anytime. Create, score, and tailor your resume in 60 seconds: match score, gap analysis, and ATS-friendly PDF included.",
    locale: "en_US",
    // OG image auto-served from app/opengraph-image.tsx
  },
  twitter: {
    card: "summary_large_image",
    title: "Free AI Resume Builder — Tailor Your Resume to Any Job | Resunova",
    description:
      "Start free, upgrade anytime. Create, score, and tailor your resume in 60 seconds (match score, gap analysis, and ATS-friendly PDF).",
    // Twitter image auto-served from app/twitter-image.tsx
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon:     [{ url: "/favicon.ico" }],
    shortcut: "/favicon.ico",
    apple:    "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  verification: {
    // Set GOOGLE_SITE_VERIFICATION env var to your Search Console token.
    // Get it at: search.google.com/search-console → Add property → HTML tag method.
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
};

export const viewport: Viewport = {
  themeColor: "#0969da",
  width: "device-width",
  initialScale: 1,
};

const GA_ID = "G-77DE1SKZVP";

// JSON-LD structured data — helps Google understand the product.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id":   `${SITE_URL}/#org`,
      "name":  SITE_NAME,
      "url":   SITE_URL,
      "logo":  `${SITE_URL}/favicon.ico`,
    },
    {
      "@type": "WebSite",
      "@id":   `${SITE_URL}/#website`,
      "url":   SITE_URL,
      "name":  SITE_NAME,
      "publisher": { "@id": `${SITE_URL}/#org` },
      "inLanguage": "en-US",
    },
    {
      "@type": "SoftwareApplication",
      "name": SITE_NAME,
      "applicationCategory": "BusinessApplication",
      "operatingSystem": "Web",
      "url": SITE_URL,
      "description":
        "Free AI resume builder for students and the community. Start free, upgrade anytime: it tailors your resume to any job description, scores your fit, and exports an ATS-friendly PDF.",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD",
      },
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={cn("font-sans", geist.variable)}>
      <head>
        {/* Modern-API shims for pdf.js's browser baseline — must precede every app chunk. */}
        <script dangerouslySetInnerHTML={{ __html: MODERN_API_POLYFILL_SCRIPT }} />
        {/* Inline theme-init: read localStorage before first paint → no FOUC. Default = light. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('rn-theme')||'light';document.documentElement.setAttribute('data-theme',t);}catch(e){}})();` }} />
        {/* OAuth may land on *.github.io; jump to custom domain before React hydrates (keep hash tokens). */}
        <script
          dangerouslySetInnerHTML={{
            __html: OAUTH_HOST_REDIRECT_SCRIPT,
          }}
        />
        {/* GitHub Pages may serve staging over HTTP before the custom-domain TLS cert is ready. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var c=globalThis.crypto;if(c&&!c.randomUUID){c.randomUUID=function(){return'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(n){var r=c.getRandomValues(new Uint8Array(1))[0];return(Number(n)^r&15>>Number(n)/4).toString(16)})};}}catch(e){}})();` }} />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        {process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
        )}
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            /* The signed-in app lives at /?view=analyze|jobs|library|..., so the
               automatic page_view reported every in-app screen under app/page.tsx's
               marketing title and the Pages report could not tell a bounce from a
               power user. The title is resolved HERE, in the same script that sends
               the page_view, rather than from React: gtag loads afterInteractive, so
               anything set during render would race the hit it is trying to label —
               and sending a second corrected page_view would double the count. */
            var __rnTitles = ${JSON.stringify(APP_VIEW_TITLES)};
            var __rnTitle = null;
            try {
              var __rnView = (new URLSearchParams(location.search).get('view') || '').toLowerCase();
              if (__rnView) __rnTitle = __rnTitles[__rnView] || null;
            } catch (e) {}

            /* Three cheap signals on every automatic page_view, so a traffic
               spike is explainable from the GA4 UI alone instead of a manual
               drill-down through every report. landing_referrer_host and
               landing_deep_entry together catch a cold hit on one specific
               /jobs/<uuid>/ URL with no referrer — the shape a scraper leaves,
               since no one types or bookmarks that exact address. navigator.webdriver
               is set by every major headless-automation driver (Puppeteer,
               Playwright, Selenium) and survives even when the UA string is
               spoofed to a normal browser, which header-sniffing does not. */
            var __rnRef = 'none';
            try { if (document.referrer) { __rnRef = new URL(document.referrer).hostname || 'none'; } } catch (e) {}
            var __rnDeep = false;
            try { __rnDeep = /^\\/jobs\\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\/?$/i.test(location.pathname); } catch (e) {}
            var __rnAuto = false;
            try { __rnAuto = !!navigator.webdriver || (Array.isArray(navigator.languages) && navigator.languages.length === 0); } catch (e) {}
            var __rnSignal = { landing_referrer_host: __rnRef, landing_deep_entry: __rnDeep, landing_automation_signal: __rnAuto };

            if (__rnTitle) {
              document.title = __rnTitle;
              gtag('config', '${GA_ID}', Object.assign({ page_title: __rnTitle }, __rnSignal));
            } else {
              gtag('config', '${GA_ID}', __rnSignal);
            }
          `}
        </Script>
        <Script
          id="ld-json"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body>
        <AuthHostRedirect />
        <GoogleOneTap />
        <AnalyticsAuthEvents />
        <SignInDialogProvider>
          <AuthGate>{children}</AuthGate>
        </SignInDialogProvider>
        <Analytics />
      </body>
    </html>
  );
}
