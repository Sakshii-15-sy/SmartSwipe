"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import TinderCard from "react-tinder-card";
import Link from "next/link";
import { Job, JobCard, JobDetails, MatchRing, Monogram, SkillFit } from "@/components/jobs";

interface CardApi {
  swipe(dir?: "left" | "right" | "up" | "down"): Promise<void>;
  restoreCard(): Promise<void>;
}

type Direction = "left" | "right";

// Re-rank the deck after this many swipes so it keeps learning as you go.
const REFRESH_EVERY = 5;
// How many cards are mounted at once (top card + two peeking behind).
const VISIBLE_CARDS = 3;
const TOAST_MS = 7000;

export default function SwipePage() {
  const { status } = useSession();
  const router = useRouter();

  // `jobs` is always best-first: jobs[0] is the card on top.
  const [jobs, setJobs] = useState<Job[]>([]);
  const jobsRef = useRef<Job[]>([]);
  const [matched, setMatched] = useState(false);
  const [learning, setLearning] = useState({ liked: 0, skipped: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [stamp, setStamp] = useState<Direction | null>(null);
  const [details, setDetails] = useState<Job | null>(null);
  const [toast, setToast] = useState<{
    job: Job;
    applicationId?: string;
  } | null>(null);

  const cardRefs = useRef<Record<string, CardApi | null>>({});
  const recorded = useRef<Set<string>>(new Set()); // jobs whose swipe was already saved
  const busy = useRef(false); // a card is mid-animation (blocks button spam)
  const pendingSwipes = useRef<Set<Promise<unknown>>>(new Set());
  const swipesSinceRefresh = useRef(0);
  const refreshingRef = useRef(false);

  const updateJobs = useCallback((fn: (prev: Job[]) => Job[]) => {
    const next = fn(jobsRef.current);
    jobsRef.current = next;
    setJobs(next);
  }, []);

  // Loads the deck. When `keepTop` is set (a live re-rank), the card the user
  // is looking at stays on top so it can't change under their finger.
  const fetchJobs = useCallback(
    async (keepTop: boolean) => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      if (keepTop) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        // Make sure every swipe so far is saved, so the server learns from it
        // and doesn't send back a card that was just swiped.
        await Promise.allSettled([...pendingSwipes.current]);

        const res = await fetch("/api/jobs");
        if (!res.ok) {
          setError("Couldn't load jobs. Check your connection and try again.");
          return;
        }
        const data = await res.json();
        const fresh: Job[] = data.jobs;

        const pinned = keepTop ? jobsRef.current[0] : undefined;
        const merged = pinned
          ? [pinned, ...fresh.filter((j) => j.id !== pinned.id)]
          : fresh;

        updateJobs(() => merged);
        setMatched(Boolean(data.matched));
        setLearning(data.learning || { liked: 0, skipped: 0 });
        swipesSinceRefresh.current = 0;
      } catch {
        setError("Couldn't load jobs. Check your connection and try again.");
      } finally {
        refreshingRef.current = false;
        setRefreshing(false);
        setLoading(false);
      }
    },
    [updateJobs]
  );

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
    if (status === "authenticated") fetchJobs(false);
  }, [status, router, fetchJobs]);

  // The "added to applications" toast goes away on its own.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  async function saveSwipe(job: Job, direction: Direction) {
    try {
      const res = await fetch("/api/swipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, direction }),
      });
      const data = await res.json();

      if (direction === "right" && data.applicationId) {
        setToast({ job, applicationId: data.applicationId });
        // Start the cover letter now, in the background, so it's usually
        // ready by the time the review screen opens. The review screen
        // retries on its own if this fails.
        fetch("/api/cover-letter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ applicationId: data.applicationId }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error("Failed to record swipe:", err);
    }
  }

  // Fires once per card, whether it was dragged or swiped with a button.
  function onSwipe(dir: string, job: Job) {
    setStamp(null);
    if (dir !== "left" && dir !== "right") return;
    if (recorded.current.has(job.id)) return;
    recorded.current.add(job.id);

    if (dir === "right") setToast({ job });
    const p = saveSwipe(job, dir);
    pendingSwipes.current.add(p);
    p.finally(() => pendingSwipes.current.delete(p));
    swipesSinceRefresh.current += 1;
  }

  // Fires after the card has animated off-screen: now it's safe to remove it.
  function onCardLeftScreen(job: Job) {
    delete cardRefs.current[job.id];
    busy.current = false;
    updateJobs((prev) => prev.filter((j) => j.id !== job.id));

    if (
      swipesSinceRefresh.current >= REFRESH_EVERY ||
      jobsRef.current.length === 0
    ) {
      fetchJobs(true);
    }
  }

  const swipeTop = useCallback((dir: Direction) => {
    const top = jobsRef.current[0];
    if (!top || busy.current) return;
    const api = cardRefs.current[top.id];
    if (!api) return;
    busy.current = true;
    api.swipe(dir);
  }, []);

  // ← skips, → applies.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (details) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") swipeTop("left");
      if (e.key === "ArrowRight") swipeTop("right");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [details, swipeTop]);

  if (status === "loading" || loading) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pt-10" aria-busy="true">
        <div className="skeleton mb-3 h-7 w-40 rounded-lg" />
        <div className="skeleton h-[560px] rounded-3xl" />
        <p className="mt-4 text-center text-sm text-mute">Finding your matches…</p>
      </div>
    );
  }

  const learnedFrom = learning.liked + learning.skipped;
  const top = jobs[0];
  // Render the first few cards, reversed, so jobs[0] is last in the DOM and
  // therefore sits on top of the stack.
  const visible = jobs.slice(0, VISIBLE_CARDS).reverse();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 md:pb-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,440px)_1fr] lg:justify-center">
        {/* ------------------------------------------------------ the deck */}
        <section aria-label="Job deck" className="mx-auto w-full max-w-md lg:mx-0">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Your matches</h1>
              <p className="mt-0.5 text-sm text-mute">
                {jobs.length > 0
                  ? `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"} in your deck`
                  : "You're all caught up"}
              </p>
            </div>
            {jobs.length > 0 && (
              <span
                className={`chip ${matched ? "bg-cobalt-tint text-cobalt-deep" : "bg-caution-tint text-caution"}`}
                role="status"
              >
                {!matched
                  ? "Newest first"
                  : refreshing
                    ? "Updating…"
                    : learnedFrom > 0
                      ? `Learning from ${learnedFrom} swipes`
                      : "Ranked by your resume"}
              </span>
            )}
          </div>

          {error && (
            <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-gap/20 bg-gap-tint px-4 py-3 text-sm text-gap">
              <span>{error}</span>
              <button onClick={() => fetchJobs(false)} className="font-bold underline">
                Retry
              </button>
            </div>
          )}

          <div className="relative h-[min(600px,calc(100dvh-17rem))] min-h-[460px] w-full">
            {jobs.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#c4ccd9] bg-paper px-8 text-center">
                <p className="font-display text-xl font-bold">No more jobs right now</p>
                <p className="mt-2 text-sm text-mute">
                  New listings are added every day. Updating your resume or
                  location can also surface different roles.
                </p>
                <div className="mt-5 flex gap-2">
                  <Link href="/resume" className="btn btn-primary">Update resume</Link>
                  <Link href="/applications" className="btn btn-quiet">View applications</Link>
                </div>
              </div>
            )}

            {visible.map((job) => {
              const depth = jobs.indexOf(job); // 0 = top
              return (
                <TinderCard
                  key={job.id}
                  ref={(api: CardApi | null) => {
                    cardRefs.current[job.id] = api;
                  }}
                  onSwipe={(dir) => onSwipe(dir, job)}
                  onCardLeftScreen={() => onCardLeftScreen(job)}
                  onSwipeRequirementFulfilled={(dir) =>
                    depth === 0 && (dir === "left" || dir === "right") && setStamp(dir)
                  }
                  onSwipeRequirementUnfulfilled={() => setStamp(null)}
                  swipeRequirementType="position"
                  swipeThreshold={110}
                  preventSwipe={["up", "down"]}
                  className="absolute inset-0"
                >
                  <div
                    className="h-full w-full origin-bottom transition-[transform,opacity] duration-300"
                    style={{
                      transform: `translateY(${depth * 12}px) scale(${1 - depth * 0.045})`,
                      opacity: depth === 0 ? 1 : 1 - depth * 0.18,
                    }}
                  >
                    <JobCard
                      job={job}
                      stamp={depth === 0 ? stamp : null}
                      onDetails={() => setDetails(job)}
                    />
                  </div>
                </TinderCard>
              );
            })}
          </div>

          {jobs.length > 0 && (
            <div className="mt-8 flex items-center justify-center gap-8">
              <button
                onClick={() => swipeTop("left")}
                aria-label="Skip this job"
                className="group flex flex-col items-center gap-1.5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-line bg-paper text-mute shadow-card transition-all group-hover:scale-105 group-hover:text-ink group-active:scale-95">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </span>
                <span className="text-xs font-semibold text-mute">Skip <kbd className="hidden font-sans text-[10px] text-[#98a2b5] sm:inline">←</kbd></span>
              </button>
              <button
                onClick={() => swipeTop("right")}
                aria-label="Apply to this job"
                className="group flex flex-col items-center gap-1.5"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cobalt text-white shadow-[0_10px_24px_-8px_rgb(36_71_245/0.7)] transition-all group-hover:scale-105 group-hover:bg-cobalt-deep group-active:scale-95">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
                <span className="text-xs font-semibold text-ink-soft">Apply <kbd className="hidden font-sans text-[10px] text-[#98a2b5] sm:inline">→</kbd></span>
              </button>
            </div>
          )}
        </section>

        {/* ---------------------------------------------- the fit sidebar */}
        <aside className="hidden lg:block" aria-label="How you fit this job">
          <div className="sticky top-20 space-y-4">
            {top && (
              <div className="panel p-5">
                <div className="flex items-center gap-3">
                  <Monogram name={top.company} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{top.title}</p>
                    <p className="truncate text-xs text-mute">{top.company}</p>
                  </div>
                  <MatchRing percent={top.matchPercent} size={52} />
                </div>
                <div className="mt-4 border-t border-line pt-4">
                  <SkillFit job={top} />
                </div>
              </div>
            )}

            <div className="panel p-5">
              <h2 className="text-sm font-bold">Your deck learns from you</h2>
              <p className="mt-1 text-sm leading-relaxed text-mute">
                Apply and skip a few jobs. Every five swipes the deck is
                re-ranked toward the roles you like and away from the ones you
                don&apos;t.
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-ok-tint py-2.5">
                  <dd className="font-display text-xl font-bold text-ok">{learning.liked}</dd>
                  <dt className="text-xs font-semibold text-ok">applied</dt>
                </div>
                <div className="rounded-xl bg-fog py-2.5">
                  <dd className="font-display text-xl font-bold text-ink-soft">{learning.skipped}</dd>
                  <dt className="text-xs font-semibold text-mute">skipped</dt>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </div>

      {/* ----------------------------------------------------------- toast */}
      {toast && (
        <div
          role="status"
          className="toast-in fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-lift md:bottom-6"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{toast.job.title}</span>
            <span className="block text-xs text-white/70">Added to your applications</span>
          </span>
          {toast.applicationId ? (
            <Link
              href={`/applications/${toast.applicationId}`}
              className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-ink hover:bg-fog"
            >
              Review letter
            </Link>
          ) : (
            <span className="text-xs text-white/70">Saving…</span>
          )}
        </div>
      )}

      {details && <JobDetails job={details} onClose={() => setDetails(null)} />}
    </div>
  );
}
