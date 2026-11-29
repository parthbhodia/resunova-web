/**
 * The two JobPosting fields Google restricts to particular values. Both return
 * `undefined` when the posting does not clearly say, so the markup claims
 * nothing it cannot back.
 */

const SCHEMA_EMPLOYMENT: Record<string, string> = {
  full_time: "FULL_TIME",
  part_time: "PART_TIME",
  contract: "CONTRACTOR",
  contractor: "CONTRACTOR",
  temporary: "TEMPORARY",
  temp: "TEMPORARY",
  intern: "INTERN",
  internship: "INTERN",
  volunteer: "VOLUNTEER",
  per_diem: "PER_DIEM",
};

export function schemaEmploymentType(raw: string | null | undefined): string | undefined {
  const key = (raw ?? "").toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_+|_+$/g, "");
  return SCHEMA_EMPLOYMENT[key];
}

// Same list as resunova-api `resume_gui/jobs/us_location.py`.
const STATE_ABBR =
  "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC";

// No "Georgia": it is also a country.
const STATE_NAMES =
  "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia";

const US_PATTERNS = [
  // "Austin, TX, United States", "Remote - US", "USA"
  /(^|[,\-–(]\s*|\s)(United States( of America)?|USA|US|U\.S\.A?\.?)\)?$/,
  /^(Remote[ ,\-–]+)?(US|USA|United States)[ \-–]+Remote$/i,
  /^United States \(Remote\)$/i,
  // Workday shapes: "US, CA, Santa Clara", "US-MA-REMOTE", "(USA) MO RAYMORE"
  /^(US|USA)\s*(,|>|-\s*[A-Z]{2}\b)|^\(USA\)/,
  // "Austin, TX", "Columbia, MD 21046". ", IN" and ", DE" also mean India and
  // Germany, so those two count only with a ZIP.
  new RegExp(`,\\s*(?!IN$|DE$)(${STATE_ABBR})(\\s+\\d{5}(-\\d{4})?)?$`),
  new RegExp(`,\\s*(${STATE_NAMES})(\\s+\\d{5}(-\\d{4})?)?$`),
  /^(New York|New York City|New York, N\.Y\.|San Francisco|Los Angeles)$/,
];

// Found in live postings: TN is also Tunisia, and "Vancouver, BC OR Bay Area, CA"
// names two countries.
const NOT_ONLY_US = /\b(Tunisie|Tunisia)\b| OR /;

/** "US" only when every place named in the location reads as American. */
export function schemaCountry(location: string): "US" | undefined {
  const places = location
    .split(";")
    // Some boards append coordinates: "Denver, CO 80222 | 39.67 | -104.92".
    .map((p) => p.replace(/(\s*\|\s*-?\d+\.\d+){2}\s*$/, "").trim())
    .filter(Boolean);
  // "Spain (Remote), UK (Remote), USA (Remote)" lists several countries.
  if (!places.length || places.some((p) => NOT_ONLY_US.test(p) || p.split("(Remote)").length > 2)) {
    return undefined;
  }
  return places.every((p) => US_PATTERNS.some((re) => re.test(p))) ? "US" : undefined;
}
