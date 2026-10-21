// Run with: node scripts/fetch-jobs.js
//
// Fetches real job listings from Greenhouse and Lever's public job-board
// APIs (no API key needed — these are public, documented endpoints used by
// companies' own "Careers" pages) and from Google Jobs via SerpApi, normalizes
// them into one schema, removes duplicates, and upserts them into the `jobs`
// collection the swipe UI reads from.
//
// Each job also records:
//   postedAt        when it was posted (or last updated, see dateKind)
//   dateKind        "posted" | "updated" — so the UI never mislabels a date
//   verifiedSource  where the listing really came from:
//                     "ats"        the company's own careers-page feed
//                                  (Greenhouse / Lever)
//                     "company"    a Google Jobs result whose apply link is on
//                                  the company's own website
//                     "aggregator" a Google Jobs result that only links to a
//                                  third-party job board
//   lastSeenAt      last time this script saw the listing still being open
//
// Run it periodically (see .github/workflows/fetch-jobs.yml) or by hand.

require("dotenv").config({ path: ".env.local" });
const { MongoClient } = require("mongodb");
const { extractSkills } = require("./lib/extractSkills");
const { parseRelativeDate, toDate } = require("./lib/dates");
const { serpJobToRecord } = (() => {
// Turns one Google Jobs result (from SerpApi) into a job record for our
// database, or null if it should be skipped.
//
// Two kinds of search use this:
//  - a company search ("Amazon data analyst"): expectedCompany is set, and
//    results from other companies are dropped;
//  - a role search ("data analyst fresher"): expectedCompany is null, so jobs
//    from any company are kept.


const MAX_DESCRIPTION_LENGTH = 2000;

const slugify = (s) =>
  (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// First word of a company name, used to check whether an apply link is on the
// company's own domain, e.g. "Razorpay Software Pvt Ltd" -> "razorpay".
const companyToken = (name) =>
  (name || "").toLowerCase().trim().split(/[^a-z0-9]+/)[0] || "";

function serpJobToRecord(job, expectedCompany, { pickApplyLink, isIndiaLocation }) {
  const companyName = (job.company_name || "").trim();

  if (expectedCompany) {
    // startsWith (not "includes") so "Random Consultancy (Google Cloud
    // Partner)" doesn't slip through a search for "google".
    if (!companyName.toLowerCase().startsWith(expectedCompany.toLowerCase())) {
      return null;
    }
  } else if (!companyName) {
    return null;
  }

  const token = expectedCompany || companyToken(companyName);
  const description = (job.description || "").slice(0, MAX_DESCRIPTION_LENGTH);
  const { url: applyUrl, onCompanySite } = pickApplyLink(job, token);
  const location = job.location || "Not specified";

  if (!applyUrl || !isIndiaLocation(location)) return null;

  return {
    title: job.title,
    company: companyName || "Unknown",
    companySlug: expectedCompany || slugify(companyName),
    location,
    description,
    skills: extractSkills(`${job.title} ${description}`),
    applyUrl,
    source: "serpapi",
    verifiedSource: onCompanySite ? "company" : "aggregator",
    postedAt: parseRelativeDate(job.detected_extensions?.posted_at),
    dateKind: "posted",
    active: true,
  };
}


return { serpJobToRecord };
})();
const { buildCandidates, pickSearches } = (() => {
// Works out WHAT TO SEARCH FOR from users' resumes, so the job collection
// follows the people actually using the app instead of a fixed list.
//
// No AI call, no cost: it is plain text matching, so it runs inside the
// scheduled job for free. Three steps:
//   1. rolesFromResume(text)  -> best-fit job titles for one resume
//   2. buildCandidates(...)   -> search phrases for everyone, fairly mixed
//   3. pickSearches(...)      -> the few phrases we can afford this run,
//                                preferring ones not searched recently

// ---------------------------------------------------------------------------
// Role catalogue. Broad on purpose (tech and non-tech). A role matches when
// its words show up in the resume; the more of them, the higher it ranks.
// Plain strings are matched as whole words/phrases, case-insensitive.
// ---------------------------------------------------------------------------
const CATALOG = [
  // --- software / data / cloud
  { role: "software engineer", terms: ["java", "python", "c++", "c#", "golang", "kotlin", "data structures", "algorithms", "oop", "object oriented", "git", "software development"] },
  { role: "frontend developer", terms: ["react", "angular", "vue", "html", "css", "javascript", "typescript", "tailwind", "next.js", "responsive design"] },
  { role: "backend developer", terms: ["node.js", "express", "django", "flask", "fastapi", "spring boot", "rest api", "microservices", "graphql", "postgresql", "mysql"] },
  { role: "full stack developer", terms: ["mern", "mean stack", "full stack", "fullstack", "react", "node.js", "mongodb", "express"] },
  { role: "data analyst", terms: ["data analysis", "data analyst", "power bi", "tableau", "excel", "sql", "pandas", "data visualization", "dashboard", "looker", "statistics"] },
  { role: "data scientist", terms: ["machine learning", "scikit-learn", "statistics", "pandas", "numpy", "data science", "predictive", "regression", "classification"] },
  { role: "machine learning engineer", terms: ["machine learning", "deep learning", "pytorch", "tensorflow", "neural network", "nlp", "computer vision", "llm", "keras"] },
  { role: "data engineer", terms: ["etl", "spark", "hadoop", "airflow", "snowflake", "bigquery", "dbt", "data pipeline", "data warehouse", "kafka"] },
  { role: "business analyst", terms: ["business analysis", "business analyst", "requirements gathering", "stakeholder", "process improvement", "jira", "user stories", "power bi", "excel"] },
  { role: "devops engineer", terms: ["docker", "kubernetes", "ci/cd", "jenkins", "terraform", "ansible", "linux", "devops", "github actions"] },
  { role: "cloud engineer", terms: ["aws", "azure", "gcp", "cloud computing", "ec2", "s3", "lambda", "cloud"] },
  { role: "android developer", terms: ["android", "kotlin", "jetpack", "android studio"] },
  { role: "ios developer", terms: ["ios", "swift", "swiftui", "xcode"] },
  { role: "flutter developer", terms: ["flutter", "dart"] },
  { role: "qa engineer", terms: ["selenium", "manual testing", "test cases", "automation testing", "testing", "qa", "postman", "cypress", "bug tracking"] },
  { role: "ui ux designer", terms: ["figma", "ui/ux", "ux", "wireframe", "prototype", "user research", "adobe xd", "design system"] },
  // --- security / networking
  { role: "cyber security analyst", terms: ["cyber security", "cybersecurity", "information security", "infosec", "siem", "soc", "penetration testing", "pentest", "ethical hacking", "vulnerability", "owasp", "kali linux", "wireshark", "nmap", "burp suite", "splunk", "incident response", "firewall", "malware", "threat", "ceh", "security+", "encryption"] },
  { role: "network engineer", terms: ["ccna", "ccnp", "routing", "switching", "tcp/ip", "cisco", "network security", "vpn", "lan", "wan", "networking", "packet tracer"] },
  { role: "system administrator", terms: ["system administration", "windows server", "active directory", "linux", "bash", "shell scripting", "vmware", "it support"] },
  // --- electronics / core engineering
  { role: "embedded engineer", terms: ["embedded", "microcontroller", "arduino", "stm32", "arm cortex", "rtos", "esp32", "raspberry pi", "firmware", "uart", "spi", "i2c", "embedded c"] },
  { role: "vlsi engineer", terms: ["vlsi", "verilog", "vhdl", "fpga", "rtl", "asic", "cadence", "xilinx", "systemverilog", "digital design"] },
  { role: "electronics engineer", terms: ["electronics", "circuit", "pcb", "analog", "digital electronics", "signal processing", "communication systems", "matlab", "proteus", "multisim"] },
  { role: "iot engineer", terms: ["iot", "internet of things", "sensors", "mqtt", "esp32", "raspberry pi", "arduino"] },
  { role: "mechanical engineer", terms: ["solidworks", "autocad", "catia", "ansys", "cad", "thermodynamics", "manufacturing", "mechanical design", "creo", "gd&t"] },
  { role: "civil engineer", terms: ["staad", "etabs", "revit", "autocad civil", "site supervision", "estimation", "surveying", "structural design", "construction"] },
  { role: "electrical engineer", terms: ["plc", "scada", "power systems", "electrical design", "transformer", "switchgear", "motor control", "etap"] },
  // --- business / creative / people
  { role: "digital marketing executive", terms: ["seo", "google ads", "social media marketing", "digital marketing", "content marketing", "email marketing", "google analytics", "facebook ads", "sem", "canva"] },
  { role: "content writer", terms: ["content writing", "copywriting", "blog", "editing", "proofreading", "technical writing", "content creation"] },
  { role: "graphic designer", terms: ["photoshop", "illustrator", "indesign", "coreldraw", "graphic design", "branding", "after effects", "premiere pro"] },
  { role: "hr executive", terms: ["recruitment", "talent acquisition", "onboarding", "payroll", "human resources", "hr operations", "employee engagement", "sourcing"] },
  { role: "accountant", terms: ["tally", "gst", "accounting", "bookkeeping", "taxation", "accounts payable", "accounts receivable", "tds", "balance sheet", "audit"] },
  { role: "financial analyst", terms: ["financial modeling", "financial analysis", "valuation", "equity research", "forecasting", "budgeting", "cfa", "investment banking"] },
  { role: "sales executive", terms: ["sales", "lead generation", "business development", "crm", "cold calling", "client acquisition", "salesforce"] },
  { role: "customer support executive", terms: ["customer support", "customer service", "call center", "voice process", "zendesk", "ticketing", "client handling"] },
  { role: "operations executive", terms: ["supply chain", "logistics", "inventory", "procurement", "operations management", "vendor management"] },
  { role: "teacher", terms: ["teaching", "lesson plan", "curriculum", "b.ed", "classroom", "tutoring"] },
];

// Job-title words used to spot titles written in the resume itself
// ("Security Analyst Intern", "Site Reliability Engineer", "Staff Nurse"...).
const TITLE_NOUNS =
  "Engineer|Developer|Analyst|Designer|Scientist|Manager|Consultant|Administrator|Architect|Tester|Specialist|Executive|Accountant|Writer|Officer|Associate|Technician|Programmer|Coordinator|Researcher|Nurse|Teacher|Lecturer|Trainee";
const TITLE_RE = new RegExp(
  `\\b((?:[A-Z][A-Za-z+#./&-]*\\s+){0,2}(?:${TITLE_NOUNS}))\\b`,
  "g"
);
// Words that can sneak in front of a title but are not part of it.
const TITLE_STOP = new Set([
  "the", "and", "as", "of", "a", "an", "to", "for", "with", "in", "on", "at", "by", "my", "our",
  "project", "team", "senior", "junior", "lead", "chief", "head", "principal", "assistant",
  "student", "association", "club", "college", "university", "secretary", "coordinator",
  "responsible", "worked", "working", "role", "position", "profile", "objective",
]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Compile each term once: whole-word match that still works for "c++", "ci/cd".
const COMPILED = CATALOG.map((entry) => ({
  role: entry.role,
  terms: entry.terms.map((t) => ({
    term: t,
    re: new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`, "i"),
  })),
}));

function cleanTitle(raw) {
  const words = raw.trim().split(/\s+/);
  while (words.length > 1 && TITLE_STOP.has(words[0].toLowerCase())) words.shift();
  // "Data Analyst Intern" -> keep the role, drop the level word
  while (words.length > 1 && /^(intern|trainee)$/i.test(words[words.length - 1])) words.pop();
  const title = words.join(" ").toLowerCase();
  if (words.length < 2) return null; // a bare "Analyst" is too vague to search
  if (TITLE_STOP.has(words[0].toLowerCase())) return null;
  return title;
}

/** Early career? Searches add "fresher" so the results are entry-level roles. */
function isEarlyCareer(text) {
  const years = [...text.matchAll(/(\d{1,2})\s*\+?\s*years?\b/gi)]
    .map((m) => Number(m[1]))
    .filter((n) => n <= 40);
  if (years.length > 0 && Math.max(...years) >= 3) return false;
  return true; // no clear senior signal: treat as entry-level (our users are mostly students)
}

/**
 * Best-fit job titles for one resume, best first.
 * @param {string} text resume text
 * @param {number} limit how many titles to return
 * @returns {string[]}
 */
function rolesFromResume(text, limit = 4) {
  if (!text || text.trim().length < 40) return [];
  const scores = new Map();
  const add = (role, pts) => scores.set(role, (scores.get(role) || 0) + pts);

  // 1. catalogue: count distinct trigger words found in the resume
  for (const { role, terms } of COMPILED) {
    const hits = terms.filter(({ re }) => re.test(text)).length;
    // one stray word (e.g. "git") isn't evidence of a career direction
    if (hits >= 2) add(role, hits);
  }

  // 2. titles the person has literally written (internships, projects, headline)
  const written = new Map();
  for (const m of text.matchAll(TITLE_RE)) {
    const t = cleanTitle(m[1]);
    if (t) written.set(t, (written.get(t) || 0) + 1);
  }
  for (const [title, count] of written) {
    // a written title that matches a catalogue role boosts that role;
    // otherwise it is searched as-is (this is what covers unusual fields)
    const known = CATALOG.find((c) => c.role === title || title.includes(c.role));
    if (known) add(known.role, 3 + count);
    else add(title, 2 + count);
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([role]) => role);
}

/**
 * Search phrases for one resume, best first.
 * @param {string} text
 * @param {string} [city] preferred city from the user's profile
 */
function queriesForResume(text, city) {
  const roles = rolesFromResume(text);
  const level = isEarlyCareer(text) ? " fresher" : "";
  const out = roles.map((r) => `${r}${level}`);
  const c = (city || "").trim();
  // nearby jobs matter to students: add a city-specific search for the best role
  if (c && roles[0]) out.splice(1, 0, `${roles[0]}${level} ${c}`);
  return out;
}

/**
 * Mixes every user's phrases fairly (everyone's best phrase first, then
 * everyone's second best, ...) and removes repeats, so a few users can't use
 * up the whole search budget.
 * @param {{text:string, city?:string}[]} resumes
 * @returns {string[]}
 */
function buildCandidates(resumes) {
  const perUser = resumes.map((r) => queriesForResume(r.text, r.city));
  const seen = new Set();
  const out = [];
  const longest = Math.max(0, ...perUser.map((q) => q.length));
  for (let i = 0; i < longest; i++) {
    for (const queries of perUser) {
      const q = queries[i];
      if (!q) continue;
      const key = q.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(q);
    }
  }
  return out;
}

/**
 * Chooses which phrases to actually search this run.
 * Never-searched phrases go first (new users get results on the next run),
 * then the ones searched longest ago; order from buildCandidates breaks ties.
 * @param {string[]} candidates
 * @param {Record<string, Date|number|string>} lastRun phrase (lowercase) -> last search time
 * @param {number} max search budget for this run
 */
function pickSearches(candidates, lastRun, max) {
  const when = (q) => {
    const t = lastRun[q.toLowerCase()];
    return t ? new Date(t).getTime() : -Infinity;
  };
  return candidates
    .map((q, i) => ({ q, i, t: when(q) }))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .slice(0, Math.max(0, max))
    .map((x) => x.q);
}


return { buildCandidates, pickSearches };
})();

// ---------------------------------------------------------------------------
// CONFIG: add/remove company slugs here. Find a company's Greenhouse slug in
// their careers page URL, e.g. boards.greenhouse.io/<slug> — and Lever's the
// same way, e.g. jobs.lever.co/<slug>. Not every company listed here is
// guaranteed to still use that ATS — verify by checking the URL loads jobs
// before relying on it for your demo.
//
// These are picked for having a meaningful India presence, but global
// companies (Airbnb, Stripe, etc.) also post India-based roles sometimes —
// feel free to add more slugs and let the location filter below sort it out.
// ---------------------------------------------------------------------------
const GREENHOUSE_SLUGS = [
  "razorpay", "cred", "meesho", "groww", "airbnb", "stripe", "pinterest", "robinhood",
  // Large MNCs like Google/Meta/Amazon almost certainly do NOT use
  // Greenhouse's public board API — they run their own closed career
  // platforms. Included here so you can confirm either way; expect these
  // to 404 and get skipped automatically.
  "google", "meta", "amazon",
];
const LEVER_SLUGS = [
  "freshworks", "postman", "browserstack", "clevertap", "netflix", "shopify", "figma",
];

// Only keep listings actually based in India — global companies post plenty
// of US/EU roles too, and this filters those out.
const INDIA_LOCATION_KEYWORDS = [
  "india", "bangalore", "bengaluru", "mumbai", "delhi", "gurgaon", "gurugram",
  "pune", "hyderabad", "chennai", "noida", "kolkata", "ahmedabad",
];

function isIndiaLocation(location) {
  if (!location) return false;
  const lower = location.toLowerCase();
  return INDIA_LOCATION_KEYWORDS.some((kw) => lower.includes(kw));
}

// SerpApi (Google Jobs) — this is what actually surfaces MNCs like Google,
// Meta, and Amazon, since they don't expose public Greenhouse/Lever APIs.
// Needs a free key from serpapi.com (free tier: ~100 searches/month — this
// is a real budget limit, see the query count and cron schedule notes below).
// If SERPAPI_KEY isn't set, this step is skipped automatically — the
// Greenhouse/Lever fetching above still works fine without it.
const SERPAPI_KEY = process.env.SERPAPI_KEY;

// WHAT TO SEARCH FOR comes from the people using the app: every uploaded
// resume is turned into role searches ("cyber security analyst fresher",
// "mechanical engineer fresher Solapur", ...) by scripts/lib/roleQueries.js.
// Nothing here is tied to one career. A new user's resume adds new searches
// on the next run.
//
// SerpApi's free plan is ~100 searches a month and the scheduled run happens
// every 3rd day (~10 runs), so each run is capped. Searches nobody has run
// yet go first, then the ones run longest ago, so every field gets its turn.
const MAX_SEARCHES_PER_RUN = Number(process.env.SERPAPI_MAX_SEARCHES) || 8;

// Used only to fill spare slots (and when nobody has uploaded a resume yet),
// so the deck is never empty. Broad on purpose.
const STARTER_SEARCHES = [
  "software engineer fresher",
  "data analyst fresher",
  "business analyst fresher",
  "customer support executive fresher",
];

const MAX_DESCRIPTION_LENGTH = 2000;
const DAY_MS = 86400000;
// SerpApi only returns a sample of each company's listings per search, so a
// job missing from one run isn't proof it's closed. Give those a week.
const SERPAPI_STALE_AFTER_DAYS = 7;

function decodeHtmlEntities(str) {
  const entities = {
    "&nbsp;": " ",
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
    "&mdash;": "—",
    "&ndash;": "–",
    "&hellip;": "…",
    "&rsquo;": "'",
    "&lsquo;": "'",
    "&rdquo;": '"',
    "&ldquo;": '"',
  };
  return str.replace(/&#?\w+;/g, (match) => {
    if (entities[match]) return entities[match];
    const numMatch = match.match(/^&#(\d+);$/);
    if (numMatch) return String.fromCharCode(parseInt(numMatch[1], 10));
    const hexMatch = match.match(/^&#x([0-9a-fA-F]+);$/);
    if (hexMatch) return String.fromCharCode(parseInt(hexMatch[1], 16));
    return match; // unknown entity — leave as-is rather than guessing
  });
}

function stripHtml(html) {
  if (!html) return "";
  // Some Greenhouse boards return descriptions with tags already
  // HTML-escaped (e.g. "&lt;h2&gt;" instead of "<h2>"), so decode entities
  // FIRST, then strip whatever real tags that reveals.
  const decoded = decodeHtmlEntities(html);
  return decoded
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function prettyCompany(slug) {
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

// For a Google Jobs result, prefer an apply link that lives on the company's
// OWN website (e.g. careers.google.com for Google). Only then is the listing
// marked as coming from the company; otherwise it's labelled as an aggregator
// result, so the "verified" badge in the app is never overstated.
function pickApplyLink(job, expectedCompany) {
  const links = [
    ...(job.apply_options || []).map((o) => o.link),
    ...(job.related_links || []).map((l) => l.link),
  ].filter(Boolean);

  const token = expectedCompany.toLowerCase().replace(/[^a-z0-9]/g, "");
  const ownSite = links.find((link) => {
    try {
      const host = new URL(link).hostname.toLowerCase();
      return host
        .split(".")
        .some((label) => label === token || label.startsWith(token));
    } catch {
      return false;
    }
  });

  if (ownSite) return { url: ownSite, onCompanySite: true };
  return { url: links[0] || null, onCompanySite: false };
}

async function fetchGreenhouseJobs(slug) {
  const url = `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`Greenhouse [${slug}]: HTTP ${res.status}, skipping`);
      return [];
    }
    const data = await res.json();
    return (data.jobs || [])
      .map((job) => {
        const description = stripHtml(job.content).slice(0, MAX_DESCRIPTION_LENGTH);
        // first_published is the real posting date when the board provides
        // it; updated_at is only "last edited", so label it honestly.
        const published = toDate(job.first_published);
        const updated = toDate(job.updated_at);
        return {
          title: job.title,
          company: prettyCompany(slug),
          companySlug: slug,
          location: job.location?.name || "Not specified",
          description,
          skills: extractSkills(`${job.title} ${description}`),
          applyUrl: job.absolute_url,
          source: "greenhouse",
          verifiedSource: "ats",
          postedAt: published || updated,
          dateKind: published ? "posted" : "updated",
          active: true,
        };
      })
      .filter((job) => isIndiaLocation(job.location));
  } catch (err) {
    console.warn(`Greenhouse [${slug}]: fetch failed —`, err.message);
    return [];
  }
}

async function fetchLeverJobs(slug) {
  const url = `https://api.lever.co/v0/postings/${slug}?mode=json`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`Lever [${slug}]: HTTP ${res.status}, skipping`);
      return [];
    }
    const postings = await res.json();
    return (postings || [])
      .map((job) => {
        const description = stripHtml(
          job.descriptionPlain || job.description
        ).slice(0, MAX_DESCRIPTION_LENGTH);
        return {
          title: job.text,
          company: prettyCompany(slug),
          companySlug: slug,
          location: job.categories?.location || "Not specified",
          description,
          skills: extractSkills(`${job.text} ${description}`),
          applyUrl: job.hostedUrl || job.applyUrl,
          source: "lever",
          verifiedSource: "ats",
          postedAt: toDate(job.createdAt), // epoch milliseconds
          dateKind: "posted",
          active: true,
        };
      })
      .filter((job) => isIndiaLocation(job.location));
  } catch (err) {
    console.warn(`Lever [${slug}]: fetch failed —`, err.message);
    return [];
  }
}

async function fetchSerpApiJobs(query) {
  const url = `https://serpapi.com/search.json?engine=google_jobs&q=${encodeURIComponent(
    query
  )}&location=India&hl=en&api_key=${SERPAPI_KEY}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`SerpApi ["${query}"]: HTTP ${res.status}, skipping`);
      return [];
    }
    const data = await res.json();
    if (data.error) {
      console.warn(`SerpApi ["${query}"]: ${data.error}`);
      return [];
    }
    return (data.jobs_results || [])
      .map((job) =>
        serpJobToRecord(job, null, { pickApplyLink, isIndiaLocation })
      )
      .filter(Boolean);
  } catch (err) {
    console.warn(`SerpApi ["${query}"]: fetch failed —`, err.message);
    return [];
  }
}

function dedupe(jobs) {
  const seen = new Set();
  const result = [];
  for (const job of jobs) {
    const signature = `${job.company}|${job.title}|${job.location}`
      .toLowerCase()
      .trim();
    if (seen.has(signature)) continue;
    seen.add(signature);
    result.push(job);
  }
  return result;
}

// Marks listings that have disappeared as inactive, so the swipe deck never
// shows a dead link. For company feeds (Greenhouse/Lever) the feed is
// complete, so "not in today's feed" means closed — but we only judge a
// company if we actually got jobs back for it this run, so one failed request
// can't wipe a company's listings.
async function deactivateStale(collection, allJobs, runStart) {
  const bySource = new Map();
  for (const job of allJobs) {
    if (!bySource.has(job.source)) bySource.set(job.source, new Set());
    bySource.get(job.source).add(job.companySlug);
  }

  for (const [source, companies] of bySource) {
    const notSeenSince =
      source === "serpapi"
        ? new Date(runStart.getTime() - SERPAPI_STALE_AFTER_DAYS * DAY_MS)
        : runStart;

    const filter = {
      source,
      active: { $ne: false },
      $or: [
        { lastSeenAt: { $lt: notSeenSince } },
        { lastSeenAt: { $exists: false } },
      ],
    };
    if (source !== "serpapi") {
      // `company` is matched too so rows saved by older versions of this
      // script (which stored the raw lowercase slug there) are covered.
      filter.$and = [
        {
          $or: [
            { companySlug: { $in: [...companies] } },
            { company: { $in: [...companies] } },
          ],
        },
      ];
    }

    const result = await collection.updateMany(filter, {
      $set: { active: false },
    });
    if (result.modifiedCount > 0) {
      console.log(
        `Marked ${result.modifiedCount} ${source} listing(s) as no longer open.`
      );
    }
  }
}

// Works out this run's searches from the resumes in the database.
async function chooseSearches(db) {
  const resumes = await db
    .collection("resumes")
    .find({ text: { $type: "string" } })
    .project({ userId: 1, text: 1 })
    .toArray();
  const profiles = await db
    .collection("profiles")
    .find({})
    .project({ userId: 1, location: 1 })
    .toArray();
  const cityOf = new Map(profiles.map((p) => [String(p.userId), p.location]));

  const fromResumes = buildCandidates(
    resumes.map((r) => ({ text: r.text, city: cityOf.get(String(r.userId)) }))
  );
  // starters go last: they only fill budget the users' searches didn't need
  const seen = new Set(fromResumes.map((q) => q.toLowerCase()));
  const candidates = [
    ...fromResumes,
    ...STARTER_SEARCHES.filter((q) => !seen.has(q.toLowerCase())),
  ];

  const log = await db.collection("searchlog").find({}).toArray();
  const lastRun = Object.fromEntries(log.map((l) => [l.query, l.lastRunAt]));

  // users' searches get priority over starters regardless of age
  const userPicks = pickSearches(fromResumes, lastRun, MAX_SEARCHES_PER_RUN);
  const spare = MAX_SEARCHES_PER_RUN - userPicks.length;
  const starterPicks =
    spare > 0
      ? pickSearches(candidates.slice(fromResumes.length), lastRun, spare)
      : [];
  console.log(
    `${resumes.length} resume(s) found -> ${fromResumes.length} possible searches.`
  );
  return [...userPicks, ...starterPicks];
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in .env.local");
    process.exit(1);
  }

  console.log("Fetching from Greenhouse...");
  const greenhouseResults = await Promise.all(
    GREENHOUSE_SLUGS.map(fetchGreenhouseJobs)
  );

  console.log("Fetching from Lever...");
  const leverResults = await Promise.all(LEVER_SLUGS.map(fetchLeverJobs));

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "smartswipe");

  let serpApiResults = [];
  if (SERPAPI_KEY) {
    const searches = await chooseSearches(db);
    console.log(
      `Fetching from SerpApi (Google Jobs): ${searches.length} searches chosen from users' resumes:`
    );
    searches.forEach((q) => console.log(`  - ${q}`));
    const results = await Promise.all(searches.map(fetchSerpApiJobs));
    serpApiResults = results.flat();
    const now = new Date();
    for (const q of searches) {
      await db
        .collection("searchlog")
        .updateOne({ query: q.toLowerCase() }, { $set: { lastRunAt: now } }, { upsert: true });
    }
  } else {
    console.log(
      "Skipping SerpApi — no SERPAPI_KEY set in .env.local " +
        "(get a free key at serpapi.com if you want MNC listings like Google/Amazon/Meta)."
    );
  }

  const allJobs = dedupe([
    ...greenhouseResults.flat(),
    ...leverResults.flat(),
    ...serpApiResults,
  ]);

  console.log(`Fetched ${allJobs.length} unique jobs after de-duplication.`);

  if (allJobs.length === 0) {
    await client.close();
    console.warn(
      "No jobs fetched — check your company slugs in scripts/fetch-jobs.js, " +
        "the companies listed may no longer be publicly hosted on that ATS, " +
        "or none of their open roles are currently based in India (see " +
        "INDIA_LOCATION_KEYWORDS if you want to loosen that filter)."
    );
    return;
  }

  const collection = db.collection("jobs");

  const runStart = new Date();
  let upserted = 0;
  for (const job of allJobs) {
    await collection.updateOne(
      { applyUrl: job.applyUrl }, // upsert key — avoids duplicate re-inserts on repeat runs
      {
        $set: { ...job, lastSeenAt: runStart },
        // createdAt = when WE first saw the job. It's only set on insert so
        // re-running this script doesn't make old listings look brand new.
        $setOnInsert: { createdAt: runStart },
      },
      { upsert: true }
    );
    upserted++;
  }
  console.log(`Upserted ${upserted} jobs into the database.`);

  await deactivateStale(collection, allJobs, runStart);

  await client.close();
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Job collection failed:", err);
    process.exit(1);
  });
}

module.exports = { chooseSearches };
