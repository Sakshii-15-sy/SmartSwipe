import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { extractSkills, matchPercent, skillGap } from "@/lib/skills";
import { summarizeJob } from "@/lib/summarize";
import { scoreJobs } from "@/lib/ranking";
import { embedTexts } from "@/lib/embedding-client";

export const maxDuration = 30;

const POOL_SIZE = 200; // newest jobs pulled from the DB and ranked
const DECK_SIZE = 50; // jobs actually sent to the swipe deck
const LEARN_WINDOW = 25; // how many recent likes / skips the ranking learns from
const LAZY_EMBED_TIMEOUT_MS = 8000;

interface JobDoc {
  _id: { toString(): string };
  title: string;
  company: string;
  location: string;
  description: string;
  applyUrl: string;
  source: string;
  postedAt?: Date | null;
  dateKind?: "posted" | "updated";
  lastSeenAt?: Date | null;
  verifiedSource?: "ats" | "company" | "aggregator";
  embedding?: number[];
}

// GET: the user's swipe deck. Active listings they haven't swiped on yet,
// ranked by relevance to their resume AND what they've liked/skipped so far,
// each with a match %, the skills they have / are missing, and freshness info.
//
// Ranking uses embeddings stored in the database (jobs are embedded by
// scripts/embed_jobs.py after each fetch, resumes at upload time), so this
// route never waits on the Python service being awake.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  // --- what has this user already swiped? (newest first) -----------------
  const swipes = await db
    .collection("swipes")
    .find({ userId })
    .project({ jobId: 1, direction: 1 })
    .sort({ createdAt: -1 })
    .toArray();

  const excludeIds = swipes.map((s) => s.jobId);
  const recentLikedIds = swipes
    .filter((s) => s.direction === "right")
    .slice(0, LEARN_WINDOW)
    .map((s) => s.jobId);
  const recentSkippedIds = swipes
    .filter((s) => s.direction === "left")
    .slice(0, LEARN_WINDOW)
    .map((s) => s.jobId);

  // --- candidate pool ------------------------------------------------------
  const filter: Record<string, unknown> = {
    active: { $ne: false },
    _id: { $nin: excludeIds },
  };
  // Fake listings from `npm run seed` (example.com links) are kept out of the
  // deck so only real jobs are shown. SHOW_SAMPLE_JOBS=true brings them back
  // for offline testing.
  if (process.env.SHOW_SAMPLE_JOBS !== "true") {
    filter.source = { $ne: "sample" };
    filter.applyUrl = { $not: /^https?:\/\/(www\.)?example\.com/ };
  }

  const jobs = (await db
    .collection("jobs")
    .find(filter)
    .sort({ postedAt: -1, createdAt: -1 }) // freshest first; the fallback order
    .limit(POOL_SIZE)
    .toArray()) as unknown as JobDoc[];

  // --- resume + its embedding ---------------------------------------------
  const resumeDoc = await db.collection("resumes").findOne({ userId });
  const userSkills = resumeDoc?.text ? extractSkills(resumeDoc.text) : [];

  let resumeVec: number[] | null = resumeDoc?.embedding ?? null;
  if (resumeDoc?.text && !resumeVec) {
    // The resume was uploaded while the matching service was asleep. Try again
    // now (briefly), and keep the result so this only happens once.
    const vecs = await embedTexts(
      [String(resumeDoc.text).slice(0, 6000)],
      LAZY_EMBED_TIMEOUT_MS
    );
    resumeVec = vecs?.[0] ?? null;
    if (resumeVec) {
      await db
        .collection("resumes")
        .updateOne({ userId }, { $set: { embedding: resumeVec } });
    }
  }

  // --- rank ----------------------------------------------------------------
  const scoreById = new Map<string, { learned: number; plain: number }>();
  let learning = { liked: 0, skipped: 0 };

  if (resumeVec) {
    const learnIds = [...recentLikedIds, ...recentSkippedIds];
    const learnJobs =
      learnIds.length > 0
        ? await db
            .collection("jobs")
            .find({ _id: { $in: learnIds } })
            .project({ embedding: 1 })
            .toArray()
        : [];
    const embById = new Map<string, number[]>(
      learnJobs
        .filter((j) => Array.isArray(j.embedding))
        .map((j) => [j._id.toString(), j.embedding as number[]])
    );
    const vecsFor = (ids: { toString(): string }[]) =>
      ids
        .map((id) => embById.get(id.toString()))
        .filter((v): v is number[] => Boolean(v));
    const liked = vecsFor(recentLikedIds);
    const skipped = vecsFor(recentSkippedIds);
    learning = { liked: liked.length, skipped: skipped.length };

    const embedded = jobs.filter((j) => Array.isArray(j.embedding));
    const { learned, plain } = scoreJobs(
      resumeVec,
      embedded.map((j) => j.embedding as number[]),
      liked,
      skipped
    );
    embedded.forEach((j, i) =>
      scoreById.set(j._id.toString(), { learned: learned[i], plain: plain[i] })
    );
  }

  const matched = scoreById.size > 0;

  // Embedded jobs first, best score first. Jobs that don't have an embedding
  // yet keep their freshest-first order after them (sort is stable).
  let ranked = matched
    ? [...jobs].sort(
        (a, b) =>
          (scoreById.get(b._id.toString())?.learned ?? -Infinity) -
          (scoreById.get(a._id.toString())?.learned ?? -Infinity)
      )
    : jobs;

  // Location preference: jobs in the preferred location come first, keeping
  // the relevance order inside each group.
  const profile = await db.collection("profiles").findOne({ userId });
  const preferredLocation = profile?.location?.trim().toLowerCase();
  if (preferredLocation) {
    const nearby: JobDoc[] = [];
    const others: JobDoc[] = [];
    for (const job of ranked) {
      (job.location || "").toLowerCase().includes(preferredLocation)
        ? nearby.push(job)
        : others.push(job);
    }
    ranked = [...nearby, ...others];
  }

  // --- shape the response ----------------------------------------------------
  return NextResponse.json({
    matched,
    // How many recent swipes the ranking is learning from (shown in the UI).
    learning,
    jobs: ranked.slice(0, DECK_SIZE).map((j) => {
      const jobSkills = extractSkills(`${j.title} ${j.description}`);
      const gap = skillGap(userSkills, jobSkills);
      const resumeScore = scoreById.get(j._id.toString())?.plain;
      const summary = summarizeJob(j.title, j.description || "");

      return {
        id: j._id.toString(),
        title: j.title,
        company: j.company,
        location: j.location,
        // The card shows a short summary, not the whole posting.
        tasks: summary.tasks,
        requirements: summary.requirements,
        facts: summary.facts,
        fullText: summary.fullText,
        applyUrl: j.applyUrl,
        source: j.source,
        skills: jobSkills,
        haveSkills: gap.have,
        missingSkills: gap.missing,
        matchPercent: resumeDoc?.text
          ? matchPercent({
              cosine: resumeScore ?? null,
              haveCount: gap.have.length,
              missingCount: gap.missing.length,
            })
          : null,
        postedAt: j.postedAt ? new Date(j.postedAt).toISOString() : null,
        dateKind: j.dateKind || "posted",
        lastSeenAt: j.lastSeenAt ? new Date(j.lastSeenAt).toISOString() : null,
        verifiedSource: j.verifiedSource || null,
      };
    }),
  });
}
