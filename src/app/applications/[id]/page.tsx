"use client";

import { useEffect, useState, useCallback, use } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { courseSearchUrl } from "@/lib/skills";
import { Monogram } from "@/components/jobs";

interface InterviewQuestion {
  question: string;
  tip: string;
}

interface ApplicationData {
  id: string;
  status: string;
  coverLetter: string;
  resumeTips: string[];
  interviewPrep: InterviewQuestion[];
  skillGap: { have: string[]; missing: string[] };
  job: {
    title: string;
    company: string;
    location: string;
    applyUrl: string;
  } | null;
}

export default function ApplicationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { status: sessionStatus } = useSession();
  const router = useRouter();

  const [application, setApplication] = useState<ApplicationData | null>(
    null
  );
  const [coverLetter, setCoverLetter] = useState("");
  const [tips, setTips] = useState<string[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [tipsLoading, setTipsLoading] = useState(false);
  const [prepLoading, setPrepLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [tipsError, setTipsError] = useState("");
  const [prepError, setPrepError] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  async function generateDraft() {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Couldn't generate a cover letter.");
        return;
      }
      setCoverLetter(data.coverLetter);
    } catch {
      setError("Couldn't generate a cover letter.");
    } finally {
      setGenerating(false);
    }
  }

  async function generateTips() {
    setTipsLoading(true);
    setTipsError("");
    try {
      const res = await fetch("/api/resume-tips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTipsError(data.error || "Couldn't generate resume tips.");
        return;
      }
      setTips(data.tips);
    } catch {
      setTipsError("Couldn't generate resume tips.");
    } finally {
      setTipsLoading(false);
    }
  }

  async function generatePrep() {
    setPrepLoading(true);
    setPrepError("");
    try {
      const res = await fetch("/api/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPrepError(data.error || "Couldn't generate interview questions.");
        return;
      }
      setQuestions(data.questions);
    } catch {
      setPrepError("Couldn't generate interview questions.");
    } finally {
      setPrepLoading(false);
    }
  }

  const fetchApplication = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/applications/${id}`);
    if (!res.ok) {
      setError("Couldn't load this application.");
      setLoading(false);
      return;
    }
    const data = await res.json();
    const app: ApplicationData = data.application;
    setApplication(app);
    setCoverLetter(app.coverLetter);
    setTips(app.resumeTips);
    setQuestions(app.interviewPrep);
    setConfirmed(app.status === "applied");
    setLoading(false);

    // First visit: write the letter, then the resume tips (one after the
    // other so we don't hit the free AI tier's rate limit with parallel calls).
    if (!app.coverLetter) {
      await generateDraft();
    }
    if (app.resumeTips.length === 0) {
      await generateTips();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (sessionStatus === "unauthenticated") {
      router.push("/login");
    }
    if (sessionStatus === "authenticated") {
      fetchApplication();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStatus, router]);

  async function handleSave() {
    setSaving(true);
    await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverLetter }),
    });
    setSaving(false);
  }

  async function handleConfirm() {
    setSaving(true);
    await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverLetter, confirm: true }),
    });
    setSaving(false);
    setConfirmed(true);
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 pt-8" aria-busy="true">
        <div className="skeleton mb-6 h-9 w-72 rounded-lg" />
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="skeleton h-[420px] rounded-2xl" />
          <div className="skeleton h-[300px] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="mx-auto mt-20 max-w-sm px-4 text-center">
        <p className="font-display text-xl font-bold">Application not found</p>
        <p className="mt-1 text-sm text-mute">{error || "It may have been removed."}</p>
        <Link href="/applications" className="btn btn-primary mt-5">Back to applications</Link>
      </div>
    );
  }

  const gap = application.skillGap;
  const wordCount = coverLetter.trim() ? coverLetter.trim().split(/\s+/).length : 0;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-28 pt-6 md:pb-12">
      <Link href="/applications" className="text-sm font-semibold text-mute hover:text-ink">
        ← Applications
      </Link>

      <div className="mt-3 flex items-center gap-3">
        <Monogram name={application.job?.company || "?"} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-extrabold">
            {application.job?.title || "Application"}
          </h1>
          {application.job && (
            <p className="truncate text-sm text-mute">
              {application.job.company} · {application.job.location}
            </p>
          )}
        </div>
        <span className={`chip ${confirmed ? "bg-ok-tint text-ok" : "bg-caution-tint text-caution"}`}>
          {confirmed ? "Applied" : "Not applied yet"}
        </span>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-gap/20 bg-gap-tint px-4 py-3 text-sm text-gap">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* ------------------------------------------------ cover letter */}
        <div className="space-y-4">
          <section className="panel p-5" aria-label="Cover letter">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Cover letter</h2>
              <button
                onClick={generateDraft}
                disabled={generating}
                className="rounded-lg px-2.5 py-1 text-xs font-bold text-cobalt hover:bg-cobalt-tint disabled:opacity-50"
              >
                {generating ? "Writing…" : "Write a new draft"}
              </button>
            </div>

            {generating && !coverLetter ? (
              <div className="space-y-2.5 py-2" aria-busy="true">
                {[100, 94, 98, 70, 100, 88, 60].map((w, i) => (
                  <div key={i} className="skeleton h-3.5 rounded" style={{ width: `${w}%` }} />
                ))}
                <p className="pt-2 text-sm text-mute">Writing a letter for this job from your resume…</p>
              </div>
            ) : (
              <>
                <label htmlFor="letter" className="sr-only">Cover letter text</label>
                <textarea
                  id="letter"
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  rows={16}
                  className="field leading-relaxed"
                  placeholder="Your cover letter will appear here."
                />
                <p className="mt-1.5 text-xs text-mute">{wordCount} words · edit freely, it&apos;s yours</p>
              </>
            )}
          </section>

          <div className="fixed inset-x-0 bottom-14 z-20 border-t border-line bg-paper/95 p-3 backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <div className="mx-auto flex max-w-5xl flex-wrap gap-2">
              {application.job?.applyUrl && (
                <a
                  href={application.job.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary flex-1 sm:flex-none"
                >
                  Apply on company site ↗
                </a>
              )}
              <button
                onClick={handleConfirm}
                disabled={saving || generating || !coverLetter}
                className="btn btn-quiet flex-1 sm:flex-none"
              >
                {confirmed ? "Update" : "I've applied"}
              </button>
              <button
                onClick={handleSave}
                disabled={saving || generating}
                className="btn btn-quiet flex-1 sm:flex-none"
              >
                {saving ? "Saving…" : "Save draft"}
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-mute">
            SmartSwipe doesn&apos;t send anything for you. Copy this letter into the
            company&apos;s form, submit there, then tap &ldquo;I&apos;ve applied&rdquo; to keep track.
          </p>
        </div>

        {/* ------------------------------------------------- side panels */}
        <div className="space-y-4">
          <section className="panel p-5" aria-label="Resume tips">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Resume tweaks for this job</h2>
              <button
                onClick={generateTips}
                disabled={tipsLoading}
                className="rounded-lg px-2.5 py-1 text-xs font-bold text-cobalt hover:bg-cobalt-tint disabled:opacity-50"
              >
                {tipsLoading ? "Thinking…" : "Refresh"}
              </button>
            </div>
            {tipsError && <p className="mb-2 text-sm text-gap">{tipsError}</p>}
            {tipsLoading && tips.length === 0 ? (
              <div className="space-y-2" aria-busy="true">
                {[100, 90, 96].map((w, i) => (
                  <div key={i} className="skeleton h-3.5 rounded" style={{ width: `${w}%` }} />
                ))}
              </div>
            ) : tips.length > 0 ? (
              <ul className="space-y-3">
                {tips.map((t, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-snug text-ink-soft">
                    <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-cobalt" />
                    {t}
                  </li>
                ))}
              </ul>
            ) : (
              !tipsError && <p className="text-sm text-mute">No tips yet.</p>
            )}
          </section>

          {(gap.have.length > 0 || gap.missing.length > 0) && (
            <section className="panel p-5" aria-label="Skill fit">
              <h2 className="mb-3 text-base font-bold">Where you stand</h2>
              {gap.have.length > 0 && (
                <div className="mb-3">
                  <p className="mb-1.5 text-xs font-semibold text-mute">On your resume</p>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.have.map((sk) => (
                      <span key={sk} className="chip bg-ok-tint text-ok">✓ {sk}</span>
                    ))}
                  </div>
                </div>
              )}
              {gap.missing.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-mute">
                    Worth learning, tap for free tutorials
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {gap.missing.map((sk) => (
                      <a
                        key={sk}
                        href={courseSearchUrl(sk)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="chip bg-gap-tint text-gap hover:bg-[#fbd9d5]"
                      >
                        {sk} ↗
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <section className="panel p-5" aria-label="Interview prep">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Interview prep</h2>
              {confirmed && questions.length > 0 && (
                <button
                  onClick={generatePrep}
                  disabled={prepLoading}
                  className="rounded-lg px-2.5 py-1 text-xs font-bold text-cobalt hover:bg-cobalt-tint disabled:opacity-50"
                >
                  {prepLoading ? "Thinking…" : "New questions"}
                </button>
              )}
            </div>

            {!confirmed ? (
              <p className="text-sm text-mute">
                Likely interview questions for this role appear here once you tap &ldquo;I&apos;ve applied&rdquo;.
              </p>
            ) : (
              <>
                {prepError && <p className="mb-2 text-sm text-gap">{prepError}</p>}
                {questions.length === 0 ? (
                  <button onClick={generatePrep} disabled={prepLoading} className="btn btn-primary w-full">
                    {prepLoading ? "Preparing questions…" : "Get likely interview questions"}
                  </button>
                ) : (
                  <ol className="space-y-2">
                    {questions.map((q, i) => (
                      <li key={i}>
                        <details className="group rounded-xl border border-line px-3.5 py-2.5 open:bg-fog/60">
                          <summary className="flex cursor-pointer list-none items-start gap-2.5 text-sm font-semibold marker:hidden">
                            <span className="mt-0.5 font-display text-cobalt">{i + 1}</span>
                            <span className="flex-1">{q.question}</span>
                            <span aria-hidden="true" className="text-mute transition-transform group-open:rotate-180">⌄</span>
                          </summary>
                          {q.tip && (
                            <p className="mt-2 pl-[22px] text-sm leading-relaxed text-ink-soft">{q.tip}</p>
                          )}
                        </details>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
