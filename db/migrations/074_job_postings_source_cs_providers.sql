-- Widen job_postings.source for three career-site systems (same pattern as 029
-- and 032): SAP SuccessFactors career sites (Under Armour), Phenom (PVH: Calvin
-- Klein, Tommy Hilfiger) and Avature (lululemon). This CHECK gates every new
-- provider; widen it here whenever one is activated.
--
-- APPLIED to prod 2026-12-01, as NOT VALID then VALIDATE so the 285k-row check
-- did not hold a write lock while the extraction worker was running.
alter table public.job_postings
  drop constraint if exists job_postings_source_check;

alter table public.job_postings
  add constraint job_postings_source_check
  check (source in (
    'greenhouse', 'ashby', 'lever', 'jibe', 'workday', 'amazon', 'appone',
    'smartrecruiters', 'rippling', 'jazzhr', 'jobvite', 'teamtailor', 'bamboohr',
    'usajobs', 'remotive', 'remoteok', 'themuse',
    'successfactors', 'phenom', 'avature'
  )) not valid;

alter table public.job_postings validate constraint job_postings_source_check;
