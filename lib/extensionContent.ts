/**
 * Extension page content, kept as data so the marketing page, the connect page
 * and any future store listing copy cannot drift apart.
 *
 * Honesty rules for this file (learned from the landing-page work):
 *   - No install counts, star ratings, or time-saved claims. Those become lies
 *     the day they are wrong, and they are the numbers a Web Store reviewer
 *     checks first.
 *   - Supported ATS is the list the extension actually has its own handling for.
 *     Do not add a platform here without it in `autoapply-extension/src/ats/` or
 *     the manifest's known-host list.
 *   - Never imply the extension submits an application. It does not, by design.
 */

/**
 * The live Chrome Web Store listing (published 2026-12). It used to come from
 * NEXT_PUBLIC_CHROME_STORE_URL so the links could stay hidden until the store
 * approved the extension; now that the listing exists, the address is part of
 * the product and lives here, so a build can never ship with the links off.
 */
export const CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/resunova-auto-fill/lineenbkdfdekcoanhlflbnohpbpbjpd";

export type AtsEntry = {
  id: string;
  name: string;
  /** Which palette hue washes the card. Each has a -bg tint and a readable -ink in both themes. */
  tone: "green" | "accent" | "amber" | "red";
  /** Which board hosts the form. `boards.` prefixes matter for Greenhouse and Ashby. */
  hosts: string;
  /** What the adapter can fill today. Partial coverage is stated, not hidden. */
  coverage: string;
  /** Routes the extension watches for this platform. */
  match: string;
};

/**
 * The sites with their own handling in the extension (`autoapply-extension/src/ats/`
 * plus the field-label adapter for the two hosts the manifest lists for it).
 * Everywhere else the generic adapter reads the form's labels.
 */
export const SUPPORTED_ATS: AtsEntry[] = [
  {
    id: "greenhouse",
    tone: "green",
    name: "Greenhouse",
    hosts: "greenhouse.io",
    coverage:
      "Name, contact details, links and your résumé, plus dropdowns such as country, work authorization and the voluntary questions you saved answers for",
    match: "*.greenhouse.io",
  },
  {
    id: "lever",
    tone: "accent",
    name: "Lever",
    hosts: "jobs.lever.co",
    coverage: "Name, contact details, location, current company, links and your résumé",
    match: "jobs.lever.co",
  },
  {
    id: "ashby",
    tone: "amber",
    name: "Ashby",
    hosts: "jobs.ashbyhq.com",
    coverage:
      "Name, contact details, links, your résumé, the company's own text boxes, and Yes/No questions you saved answers for",
    match: "jobs.ashbyhq.com",
  },
  {
    id: "workday",
    tone: "red",
    name: "Workday",
    hosts: "myworkdayjobs.com",
    coverage:
      "Partial: fills the fields on the step you are on and never moves to the next step for you",
    match: "*.myworkdayjobs.com, *.myworkdaysite.com",
  },
  {
    id: "linkedin",
    tone: "accent",
    name: "LinkedIn Easy Apply",
    hosts: "linkedin.com",
    coverage:
      "Fills the step of the Easy Apply window you are on. It never presses Next, Review or Submit",
    match: "www.linkedin.com/jobs",
  },
  {
    id: "field-labels",
    tone: "amber",
    name: "Indeed and SmartRecruiters",
    hosts: "by field label",
    coverage:
      "Name, contact details and links, read from each field's label, the same way it works on a company's own careers site",
    match: "smartapply.indeed.com, *.smartrecruiters.com",
  },
];

export const HOW_IT_WORKS = [
  {
    step: "1",
    title: "Set up your profile once",
    body: "Upload your résumé and Resunova reads your contact details, work history and education into your profile. Answer the questions every application asks, such as work authorization and visa sponsorship, once on the Application answers card.",
  },
  {
    step: "2",
    title: "Add it to Chrome and connect",
    body: "Install it from the Chrome Web Store and press Connect. You sign in on resunova.io and the extension gets its own session, which you can end from its popup or from Account settings. Your password never reaches it.",
  },
  {
    step: "3",
    title: "Open an application and press Autofill",
    body: "In one press your details, saved answers and résumé are in. It lists what it filled and what still needs you, so nothing slips through.",
  },
  {
    step: "4",
    title: "Read it, then submit it yourself",
    body: "Nothing goes to the employer until you say so. Change anything, or press Undo to put the form back, then press the site's own Submit button.",
  },
];

/**
 * What it does for the person beyond the contact fields, said as the benefit.
 * Every line is something the shipped extension does; no time-saved figures.
 */
export const FEATURES: { id: string; tone: "green" | "accent" | "amber" | "red"; title: string; body: string }[] = [
  {
    id: "answers",
    tone: "green",
    title: "Never answer the same question twice",
    body: "Tell Resunova once whether you are authorized to work here, whether you need sponsorship and where you live, and every application after that is answered for you. Anything it cannot answer is pointed out, so you do not miss a required question.",
  },
  {
    id: "draft",
    tone: "accent",
    title: "A head start on the hard questions",
    body: "\"Why do you want to work here?\" stops being a blank box. Draft with AI writes a first answer from your own experience and the job description, and drops any sentence your profile does not back up, so you edit instead of starting from nothing.",
  },
  {
    id: "learns",
    tone: "amber",
    title: "It gets quicker the more you apply",
    body: "When you answer a new question yourself, it remembers and fills it next time. Those answers stay in your browser, and you can see or delete any of them from the toolbar.",
  },
  {
    id: "referral",
    tone: "accent",
    title: "Ask for referrals without the blank page",
    body: "On LinkedIn it turns your template and the job you were looking at into a referral request, with the person's name, the role and your matching skills filled in. You copy it, adjust it and send it yourself.",
  },
  {
    id: "tracker",
    tone: "green",
    title: "Know where you applied",
    body: "Every application you fill lands in your Resunova tracker, so you are not keeping a spreadsheet on the side.",
  },
];

export const CONTROL_POINTS = [
  {
    title: "Nothing is sent without you",
    body: "It never presses Submit and never moves a form to its next step. You decide when an application goes.",
  },
  {
    title: "Mistakes are one click to undo",
    body: "Every change is recorded before it is written, so Undo puts the form back exactly as you found it.",
  },
  {
    title: "No wrong guesses on your application",
    body: "If a field already has something in it, or your profile and the page disagree, it leaves the field alone and tells you. An empty box is easy to fix; a wrong answer reaches the employer.",
  },
];

export const FAQ_ITEMS = [
  {
    q: "Does the extension submit applications for me?",
    a: "No. It fills the fields and lists what it filled. You read the form and press the site's own Submit button. That is a deliberate limit, not a missing feature.",
  },
  {
    q: "Which job sites does it work on?",
    a: "Most careers sites that have an application form. Greenhouse, Lever, Ashby, Workday, LinkedIn Easy Apply, Indeed and SmartRecruiters have their own handling. Elsewhere it reads each field's label and fills only what it is sure about, and you can press Fill this page in the toolbar popup on any page.",
  },
  {
    q: "Why does Workday support only fill one step?",
    a: "Workday runs a multi-step wizard that validates each step before showing the next. Advancing steps for you means making decisions about your application, so the extension stops at the end of the step you are on.",
  },
  {
    q: "What happens to my data?",
    a: "It uses your saved Resunova profile and the résumé you choose to fill forms. Your data stays on your account, is never sold, and an employer sees it only when you submit an application to them. If you press Draft with AI or Check match, the question or posting text you chose is sent to Resunova to do that and nothing else. Usage counts are collected only if you choose Accept on its welcome page, and they never include what you typed into a form. The privacy policy lists all of it.",
  },
  {
    q: "Does it read every page I visit?",
    a: "The extension looks at each page you open to tell whether it is a job application, and that check runs on your device. A page that is not an application is not sent anywhere or remembered, and it does not read your email, messages or browsing history.",
  },
  {
    q: "Where do the answers it fills come from?",
    a: "The fields it fills come from the profile on your account, fetched over an authenticated request. The sign-in tokens of your Resunova account are never handed to the extension.",
  },
  {
    q: "Is my information shared or sold?",
    a: "Your profile stays on your Resunova account. A recruiter sees your details only when you submit an application to them.",
  },
  {
    q: "How do I disconnect it?",
    a: "The extension holds its own session, which you can end from its popup or from Account settings on Resunova. Disconnecting does not touch your Resunova account.",
  },
  {
    q: "Do I need a Pro account?",
    a: "No. Filling forms works with any signed-in Resunova account. AI drafts are free on three applications a day and unlimited on Pro. The more complete your profile is, the more it can fill.",
  },
  {
    q: "Does it work on LinkedIn?",
    a: "On LinkedIn Easy Apply it fills the step you are on and never presses Next or Submit. In LinkedIn messages it can write a referral request for you to copy. It never sends a message, connects with anyone or applies for you.",
  },
];

export const REQUIREMENTS = [
  "Google Chrome, on desktop. Extensions do not run on mobile browsers.",
  "A free Resunova account, signed in on this device.",
  "A Career Profile with at least a name and email. Everything else is optional and fills in as you add it.",
];
