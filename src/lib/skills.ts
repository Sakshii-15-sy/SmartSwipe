// Shared skill logic: extracting skills from text, comparing a resume to a
// job (the "skill gap"), turning that into a match percentage, and building
// a "find a free course" link for a missing skill.
//
// The keyword list lives in skills-list.json so the job-collection script
// (scripts/lib/extractSkills.js) and the app use exactly the same one.

import skillData from "./skills-list.json";

export const SKILL_KEYWORDS: string[] = skillData.skills;
const CASE_SENSITIVE = new Set<string>(skillData.caseSensitive);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whole-word matching using lookarounds instead of \b. \b breaks for skills
// that end in a symbol ("C++", "C#"), and plain substring matching causes
// false hits ("Rust" inside "trust", "Java" inside "JavaScript").
// A trailing optional "s" lets "REST APIs" match "REST API".
const PATTERNS = SKILL_KEYWORDS.map((skill) => ({
  skill,
  re: new RegExp(
    `(?<![A-Za-z0-9])${escapeRegExp(skill)}s?(?![A-Za-z0-9])`,
    CASE_SENSITIVE.has(skill) ? "" : "i"
  ),
}));

export function extractSkills(text: string): string[] {
  if (!text) return [];
  return PATTERNS.filter(({ re }) => re.test(text)).map(({ skill }) => skill);
}

export function skillGap(userSkills: string[], jobSkills: string[]) {
  const user = new Set(userSkills);
  return {
    have: jobSkills.filter((s) => user.has(s)),
    missing: jobSkills.filter((s) => !user.has(s)),
  };
}

// Raw cosine similarity between a resume and a job description from a small
// sentence-embedding model usually lands around 0.10-0.60, so showing it as
// a percentage directly would make every job look like a bad match. We
// stretch that band to 0-1 first.
function semanticToUnit(cosine: number): number {
  const lo = 0.1;
  const hi = 0.6;
  return Math.min(1, Math.max(0, (cosine - lo) / (hi - lo)));
}

/**
 * Hybrid match score shown on each card:
 *   60% skill overlap (skills the job asks for that you already have)
 *   40% semantic similarity (how close the resume and job text are in meaning)
 * Falls back to whichever signal is available, and to null if neither is.
 * Capped at 98 so nothing ever claims a perfect match.
 */
export function matchPercent(opts: {
  cosine: number | null;
  haveCount: number;
  missingCount: number;
}): number | null {
  const total = opts.haveCount + opts.missingCount;
  const skillScore = total > 0 ? opts.haveCount / total : null;
  const semScore = opts.cosine === null ? null : semanticToUnit(opts.cosine);

  let score: number | null;
  if (skillScore !== null && semScore !== null && total >= 2) {
    score = 0.6 * skillScore + 0.4 * semScore;
  } else if (semScore !== null) {
    score = semScore;
  } else if (skillScore !== null) {
    score = skillScore;
  } else {
    return null;
  }
  return Math.min(98, Math.round(score * 100));
}

// A search link, not a hand-picked course: we can't vouch for a specific
// course URL staying alive, but a YouTube search for a free full course on
// the skill always works.
export function courseSearchUrl(skill: string): string {
  const q = encodeURIComponent(`${skill} full course for beginners free`);
  return `https://www.youtube.com/results?search_query=${q}`;
}
