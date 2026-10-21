// Swipe-learning ranking: a TypeScript port of matching-service/ranking.py.
//
// It runs inside the website, on vectors already stored in the database, so
// ranking works instantly and never depends on the Python service being awake.
// scripts/tests/test-ranking.ts checks it against the Python version.
//
// Idea (Rocchio relevance feedback): start from the resume vector, move it
// TOWARD the average of jobs the user liked and AWAY from the average of jobs
// they skipped, then rank jobs by cosine similarity to that adjusted vector.

// How hard each signal can pull the profile, relative to the resume (= 1.0).
// Starting values, not tuned on real user data.
export const LIKED_MAX_WEIGHT = 1.5;
export const SKIPPED_MAX_WEIGHT = 0.75;
export const FULL_STRENGTH_AT = 8; // swipes of one kind needed for full weight

type Vec = number[];

const norm = (v: Vec) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));

function unit(v: Vec): Vec {
  const n = norm(v);
  return n > 0 ? v.map((x) => x / n) : v;
}

function mean(vs: Vec[]): Vec {
  const out = new Array(vs[0].length).fill(0);
  for (const v of vs) for (let i = 0; i < out.length; i++) out[i] += v[i];
  return out.map((x) => x / vs.length);
}

const strength = (count: number) => Math.min(1, count / FULL_STRENGTH_AT);

export function buildProfile(resume: Vec, liked: Vec[], skipped: Vec[]): Vec {
  let profile = unit(resume);

  if (liked.length > 0) {
    const dir = unit(mean(liked));
    const w = LIKED_MAX_WEIGHT * strength(liked.length);
    profile = profile.map((x, i) => x + w * dir[i]);
  }
  if (skipped.length > 0) {
    const dir = unit(mean(skipped));
    const w = SKIPPED_MAX_WEIGHT * strength(skipped.length);
    profile = profile.map((x, i) => x - w * dir[i]);
  }
  return unit(profile);
}

export function cosine(query: Vec, other: Vec): number {
  const q = unit(query);
  const n = norm(other);
  if (n === 0) return 0;
  let dot = 0;
  for (let i = 0; i < q.length; i++) dot += q[i] * other[i];
  return dot / n;
}

/**
 * learned: similarity to the swipe-adjusted profile (used to RANK).
 * plain:   similarity to the plain resume (shown to the user, so the match %
 *          doesn't jump around as their taste profile shifts).
 */
export function scoreJobs(
  resume: Vec,
  jobs: Vec[],
  liked: Vec[],
  skipped: Vec[]
): { learned: number[]; plain: number[] } {
  const profile = buildProfile(resume, liked, skipped);
  return {
    learned: jobs.map((j) => cosine(profile, j)),
    plain: jobs.map((j) => cosine(resume, j)),
  };
}
