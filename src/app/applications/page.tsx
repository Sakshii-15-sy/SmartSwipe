"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Monogram } from "@/components/jobs";

interface ApplicationSummary {
  id: string;
  status: string;
  createdAt: string;
  job: { title: string; company: string; location: string } | null;
}

const STATUS: Record<string, { label: string; tone: string }> = {
  pending_cover_letter: { label: "Letter in progress", tone: "bg-fog text-ink-soft" },
  draft: { label: "Ready to review", tone: "bg-caution-tint text-caution" },
  applied: { label: "Applied", tone: "bg-ok-tint text-ok" },
};

type Filter = "all" | "todo" | "applied";

export default function ApplicationsPage() {
  const { status: sessionStatus } = useSession();
  const router = useRouter();
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/applications");
    if (res.ok) {
      const data = await res.json();
      setApplications(data.applications);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (sessionStatus === "unauthenticated") router.push("/login");
    if (sessionStatus === "authenticated") fetchApplications();
  }, [sessionStatus, router, fetchApplications]);

  const applied = applications.filter((a) => a.status === "applied");
  const todo = applications.filter((a) => a.status !== "applied");
  const shown =
    filter === "applied" ? applied : filter === "todo" ? todo : applications;

  const tabs: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "All", count: applications.length },
    { id: "todo", label: "To review", count: todo.length },
    { id: "applied", label: "Applied", count: applied.length },
  ];

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-8 md:pb-10">
      <h1 className="text-3xl font-extrabold">Applications</h1>
      <p className="mt-1.5 text-mute">
        Every job you swiped right on. Open one to edit the letter, then apply on the company&apos;s site.
      </p>

      <div role="tablist" aria-label="Filter applications" className="mt-6 inline-flex rounded-xl bg-[#e3e8f0] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={filter === t.id}
            onClick={() => setFilter(t.id)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
              filter === t.id ? "bg-paper text-ink shadow-sm" : "text-mute hover:text-ink"
            }`}
          >
            {t.label} <span className="ml-1 text-xs opacity-70">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {loading ? (
          [0, 1, 2].map((i) => <div key={i} className="skeleton h-[76px] rounded-2xl" />)
        ) : shown.length === 0 ? (
          <div className="panel border-dashed p-10 text-center">
            <p className="font-display text-lg font-bold">
              {applications.length === 0 ? "No applications yet" : "Nothing here"}
            </p>
            <p className="mt-1 text-sm text-mute">
              {applications.length === 0
                ? "Swipe right on a job and it will show up here with a draft letter."
                : "Try a different tab."}
            </p>
            {applications.length === 0 && (
              <Link href="/swipe" className="btn btn-primary mt-5">Start swiping</Link>
            )}
          </div>
        ) : (
          shown.map((app) => {
            const st = STATUS[app.status] || STATUS.pending_cover_letter;
            return (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                className="panel flex items-center gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-[#c4ccd9] hover:shadow-card"
              >
                <Monogram name={app.job?.company || "?"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {app.job?.title || "This listing was removed"}
                  </p>
                  <p className="truncate text-sm text-mute">
                    {app.job ? `${app.job.company} · ${app.job.location}` : "No longer available"}
                  </p>
                </div>
                <span className={`chip ${st.tone}`}>{st.label}</span>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
