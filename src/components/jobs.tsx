"use client";

import { useEffect, useRef } from "react";
import { courseSearchUrl } from "@/lib/skills";

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  tasks: string[];
  requirements: string[];
  facts: {
    jobType: "Internship" | "Full-time" | null;
    workMode: "Remote" | "Hybrid" | "On-site" | null;
    experience: string | null;
  };
  fullText: string;
  skills: string[];
  haveSkills: string[];
  missingSkills: string[];
  matchPercent: number | null;
  postedAt: string | null;
  dateKind: "posted" | "updated";
  verifiedSource: "ats" | "company" | "aggregator" | null;
  applyUrl?: string;
  source?: string;
}

// ------------------------------------------------------------------ helpers --

export function timeAgo(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return null;
  const days = Math.floor(ms / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 month ago" : `${months} months ago`;
}

export const TRUST: Record<
  string,
  { text: string; short: string; tone: "ok" | "caution" }
> = {
  ats: {
    text: "Verified on the company's careers page",
    short: "Verified · careers page",
    tone: "ok",
  },
  company: {
    text: "Apply link is on the company's own site",
    short: "Company site",
    tone: "ok",
  },
  aggregator: {
    text: "Found through job search, not company-verified",
    short: "Job search result",
    tone: "caution",
  },
};

// Company monogram colours: stable per company, so the same employer always
// looks the same, without needing logos (which we can't fetch reliably).
const MONOGRAMS = [
  ["#E8ECFF", "#1A35C4"],
  ["#DDF4EA", "#0B7A53"],
  ["#FFF3D6", "#8A5A00"],
  ["#FDE7F3", "#A3195B"],
  ["#E3F4FB", "#0B6A91"],
  ["#EFE8FF", "#5B2BC4"],
];

export function Monogram({ name, size = 44 }: { name: string; size?: number }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, fg] = MONOGRAMS[h % MONOGRAMS.length];
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-xl font-display font-bold"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

// -------------------------------------------------------------- match ring --

export function MatchRing({
  percent,
  size = 60,
}: {
  percent: number | null;
  size?: number;
}) {
  if (percent === null) return null;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone =
    percent >= 70 ? "#0b7a53" : percent >= 45 ? "#c27803" : "#8792a8";
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${percent} percent match`}
      title="Estimated from your resume's skills and its overall similarity to the job"
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8ecf3" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - percent / 100)}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-display text-base font-bold text-ink">{percent}</span>
        <span className="mt-0.5 text-[9px] font-semibold text-mute">match</span>
      </span>
    </div>
  );
}

// --------------------------------------------------------------- job card ---

function Bullets({ items, max }: { items: string[]; max: number }) {
  return (
    <ul className="space-y-1.5">
      {items.slice(0, max).map((t, i) => (
        <li key={i} className="flex gap-2 text-[13.5px] leading-snug text-ink-soft">
          <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-cobalt" />
          <span className="line-clamp-2">{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function JobCard({
  job,
  stamp,
  onDetails,
}: {
  job: Job;
  stamp: "left" | "right" | null;
  onDetails: () => void;
}) {
  const ago = timeAgo(job.postedAt);
  const trust = job.verifiedSource ? TRUST[job.verifiedSource] : null;
  const hasSummary = job.tasks.length > 0 || job.requirements.length > 0;
  const factChips = [
    job.facts.jobType,
    job.facts.workMode,
    job.facts.experience,
  ].filter(Boolean) as string[];

  const MAX_SKILL_CHIPS = 5;
  const skillChips = [
    ...job.haveSkills.map((s) => ({ s, have: true })),
    ...job.missingSkills.map((s) => ({ s, have: false })),
  ];

  return (
    <div className="relative flex h-full w-full select-none flex-col overflow-hidden rounded-3xl border border-line bg-paper shadow-card cursor-grab active:cursor-grabbing">
      {/* drag feedback */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 rounded-3xl transition-opacity duration-150"
        style={{
          opacity: stamp ? 1 : 0,
          background:
            stamp === "right"
              ? "linear-gradient(135deg, rgb(11 122 83 / 0.14), transparent 60%)"
              : "linear-gradient(225deg, rgb(102 114 137 / 0.18), transparent 60%)",
        }}
      >
        <span
          className={`absolute top-[34%] rounded-lg border-[3px] px-3 py-1 font-display text-2xl font-extrabold ${
            stamp === "right"
              ? "left-5 -rotate-12 border-ok text-ok"
              : "right-5 rotate-12 border-mute text-mute"
          }`}
        >
          {stamp === "right" ? "Apply" : "Skip"}
        </span>
      </div>

      {/* header */}
      <div className="flex items-start gap-3 p-5 pb-3">
        <Monogram name={job.company} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[19px] font-bold leading-tight text-ink line-clamp-2">
            {job.title}
          </h2>
          <p className="mt-0.5 truncate text-sm text-mute">
            {job.company} · {job.location}
          </p>
        </div>
        <MatchRing percent={job.matchPercent} />
      </div>

      {/* quick facts */}
      {factChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-5">
          {factChips.map((f) => (
            <span key={f} className="chip bg-fog text-ink-soft">
              {f}
            </span>
          ))}
        </div>
      )}

      {/* what matters */}
      <div className="mt-4 flex-1 space-y-4 overflow-hidden px-5">
        {job.tasks.length > 0 && (
          <section>
            <h3 className="mb-1.5 text-[13px] font-bold text-ink">What you&apos;ll do</h3>
            <Bullets items={job.tasks} max={3} />
          </section>
        )}
        {job.requirements.length > 0 && (
          <section>
            <h3 className="mb-1.5 text-[13px] font-bold text-ink">What they&apos;re asking for</h3>
            <Bullets items={job.requirements} max={3} />
          </section>
        )}
        {!hasSummary && (
          <p className="text-sm text-mute">
            This listing has no short summary. Open the details to read the full posting.
          </p>
        )}
      </div>

      {/* skill fit */}
      {skillChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-5 pt-3">
          {skillChips.slice(0, MAX_SKILL_CHIPS).map(({ s, have }) => (
            <span
              key={s}
              className={`chip ${have ? "bg-ok-tint text-ok" : "bg-gap-tint text-gap"}`}
              title={have ? "On your resume" : "Not on your resume yet"}
            >
              {have ? "✓" : "+"} {s}
            </span>
          ))}
          {skillChips.length > MAX_SKILL_CHIPS && (
            <span className="text-xs font-semibold text-mute">
              +{skillChips.length - MAX_SKILL_CHIPS} more
            </span>
          )}
        </div>
      )}

      {/* footer */}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line px-5 py-3">
        <div className="min-w-0 text-xs">
          {trust && (
            <span
              className={`chip ${trust.tone === "ok" ? "bg-ok-tint text-ok" : "bg-caution-tint text-caution"}`}
              title={trust.text}
            >
              {trust.short}
            </span>
          )}
          <span className="ml-2 text-mute">
            {ago
              ? `${job.dateKind === "updated" ? "Updated" : "Posted"} ${ago}`
              : "Date not listed"}
          </span>
        </div>
        <button
          type="button"
          onClick={onDetails}
          // don't let a click here start a drag
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold text-cobalt hover:bg-cobalt-tint"
        >
          Details
        </button>
      </div>
    </div>
  );
}

// ----------------------------------------------------------- fit breakdown --

export function SkillFit({ job }: { job: Job }) {
  return (
    <div className="space-y-4">
      {job.haveSkills.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-mute">On your resume</p>
          <div className="flex flex-wrap gap-1.5">
            {job.haveSkills.map((s) => (
              <span key={s} className="chip bg-ok-tint text-ok">✓ {s}</span>
            ))}
          </div>
        </div>
      )}
      {job.missingSkills.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-mute">
            Worth learning, tap for free tutorials
          </p>
          <div className="flex flex-wrap gap-1.5">
            {job.missingSkills.map((s) => (
              <a
                key={s}
                href={courseSearchUrl(s)}
                target="_blank"
                rel="noopener noreferrer"
                className="chip bg-gap-tint text-gap hover:bg-[#fbd9d5]"
              >
                {s} ↗
              </a>
            ))}
          </div>
        </div>
      )}
      {job.haveSkills.length === 0 && job.missingSkills.length === 0 && (
        <p className="text-sm text-mute">
          No specific tools or skills were found in this listing.
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------ details sheet --

export function JobDetails({
  job,
  onClose,
}: {
  job: Job;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const trust = job.verifiedSource ? TRUST[job.verifiedSource] : null;
  const ago = timeAgo(job.postedAt);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${job.title} at ${job.company}`}
        onClick={(e) => e.stopPropagation()}
        className="sheet-in flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-paper shadow-lift sm:rounded-3xl"
      >
        <div className="flex items-start gap-3 border-b border-line p-5">
          <Monogram name={job.company} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold leading-tight">{job.title}</h2>
            <p className="text-sm text-mute">
              {job.company} · {job.location}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              {trust && (
                <span className={`chip ${trust.tone === "ok" ? "bg-ok-tint text-ok" : "bg-caution-tint text-caution"}`}>
                  {trust.text}
                </span>
              )}
              {ago && (
                <span className="text-mute">
                  {job.dateKind === "updated" ? "Updated" : "Posted"} {ago}
                </span>
              )}
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close details"
            className="flex h-9 w-9 items-center justify-center rounded-full text-mute hover:bg-fog"
          >
            ✕
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-5">
          <section>
            <h3 className="mb-2 text-sm font-bold">How you fit</h3>
            <SkillFit job={job} />
          </section>

          <section>
            <h3 className="mb-2 text-sm font-bold">Full job description</h3>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
              {job.fullText || "No description was provided for this listing."}
            </p>
          </section>
        </div>

        {job.applyUrl && (
          <div className="border-t border-line p-4">
            <a
              href={job.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-quiet w-full"
            >
              View original listing ↗
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
