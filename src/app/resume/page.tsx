"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { extractSkills } from "@/lib/skills";

interface ResumeData {
  fileName: string;
  text: string;
  updatedAt: string;
}

export default function ResumePage() {
  const { status } = useSession();
  const router = useRouter();

  const [resume, setResume] = useState<ResumeData | null>(null);
  const [loadingResume, setLoadingResume] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [location, setLocation] = useState("");
  const [savedLocation, setSavedLocation] = useState("");
  const [savingLocation, setSavingLocation] = useState(false);

  const fetchResume = useCallback(async () => {
    setLoadingResume(true);
    const res = await fetch("/api/resume");
    if (res.ok) {
      const data = await res.json();
      setResume(data.resume);
    }
    setLoadingResume(false);
  }, []);

  const fetchProfile = useCallback(async () => {
    const res = await fetch("/api/profile");
    if (res.ok) {
      const data = await res.json();
      setLocation(data.location || "");
      setSavedLocation(data.location || "");
    }
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
    if (status === "authenticated") {
      fetchResume();
      fetchProfile();
    }
  }, [status, router, fetchResume, fetchProfile]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please choose a PDF file first");
      return;
    }

    setError("");
    setMessage("");
    setUploading(true);

    const formData = new FormData();
    formData.append("resume", file);

    const res = await fetch("/api/resume", {
      method: "POST",
      body: formData,
    });

    const data = await res.json();
    setUploading(false);

    if (!res.ok) {
      setError(data.error || "Upload failed");
      return;
    }

    setMessage(
      resume
        ? "Resume updated! Your matches will refresh with the new version."
        : "Resume uploaded successfully."
    );
    setFile(null);
    fetchResume();
  }

  async function handleSaveLocation(e: React.FormEvent) {
    e.preventDefault();
    setSavingLocation(true);
    await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location }),
    });
    setSavedLocation(location);
    setSavingLocation(false);
  }

  const skills = useMemo(
    () => (resume ? extractSkills(resume.text) : []),
    [resume]
  );
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function pickFile(f: File | undefined) {
    if (!f) return;
    if (f.type !== "application/pdf") {
      setError("That file isn't a PDF. Export your resume as a PDF and try again.");
      return;
    }
    setError("");
    setMessage("");
    setFile(f);
  }

  if (status === "loading" || loadingResume) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-10" aria-busy="true">
        <div className="skeleton mb-4 h-8 w-56 rounded-lg" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-8 md:pb-10">
      <h1 className="text-3xl font-extrabold">
        {resume ? "Your resume" : "Upload your resume"}
      </h1>
      <p className="mt-1.5 text-mute">
        {resume
          ? "A new upload refreshes your matches straight away."
          : "We read it once to match you with jobs. Nothing is sent to anyone."}
      </p>

      {resume && (
        <section className="panel mt-6 p-5" aria-label="Current resume">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{resume.fileName}</p>
              <p className="text-xs text-mute">
                Updated {new Date(resume.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </div>
            <span className="chip bg-ok-tint text-ok">Active</span>
          </div>

          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2 text-sm font-semibold">
              Skills we found{skills.length > 0 ? ` (${skills.length})` : ""}
            </p>
            {skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((sk) => (
                  <span key={sk} className="chip bg-cobalt-tint text-cobalt-deep">{sk}</span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-mute">
                We couldn&apos;t spot specific tools or skills. Make sure your
                resume lists them in text, not only in images.
              </p>
            )}
            <p className="mt-3 text-xs text-mute">
              Matches use this list plus the overall meaning of your resume.
            </p>
          </div>
        </section>
      )}

      <form onSubmit={handleUpload} className="mt-4">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files?.[0]); }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            dragging ? "border-cobalt bg-cobalt-tint" : "border-[#c4ccd9] bg-paper"
          }`}
        >
          <input
            ref={inputRef}
            id="resume-file"
            type="file"
            accept="application/pdf"
            className="sr-only"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          {file ? (
            <p className="font-semibold">{file.name}</p>
          ) : (
            <p className="font-semibold">
              {resume ? "Drop a new PDF here" : "Drop your PDF resume here"}
            </p>
          )}
          <p className="mt-1 text-sm text-mute">
            {file ? `${(file.size / 1024).toFixed(0)} KB, ready to upload` : "PDF only, up to 5 MB"}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <label htmlFor="resume-file" className="btn btn-quiet cursor-pointer">
              {file ? "Choose a different file" : "Choose file"}
            </label>
            {file && (
              <button type="submit" disabled={uploading} className="btn btn-primary">
                {uploading ? "Reading your resume…" : resume ? "Update resume" : "Upload resume"}
              </button>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-gap-tint px-3 py-2 text-sm text-gap">{error}</p>
        )}
        {message && (
          <p role="status" className="mt-3 rounded-lg bg-ok-tint px-3 py-2 text-sm text-ok">{message}</p>
        )}
      </form>

      <form onSubmit={handleSaveLocation} className="panel mt-4 p-5">
        <label htmlFor="location" className="text-sm font-semibold">
          Where do you want to work?
        </label>
        <p className="mb-3 mt-0.5 text-sm text-mute">
          Jobs in this city show first. Leave it empty to see every location equally.
        </p>
        <div className="flex gap-2">
          <input
            id="location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Pune, Bengaluru, Solapur"
            className="field flex-1"
          />
          <button
            type="submit"
            disabled={savingLocation || location === savedLocation}
            className="btn btn-primary"
          >
            {savingLocation ? "Saving…" : "Save"}
          </button>
        </div>
        {savedLocation && (
          <p className="mt-2 text-xs text-mute">Showing {savedLocation} jobs first.</p>
        )}
      </form>

      {resume && (
        <div className="mt-8 flex justify-center">
          <Link href="/swipe" className="btn btn-primary px-6 py-3 text-base">
            See my matches
          </Link>
        </div>
      )}
    </div>
  );
}
