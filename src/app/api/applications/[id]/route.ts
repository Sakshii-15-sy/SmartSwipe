import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { extractSkills, skillGap } from "@/lib/skills";

// GET: fetch one application, joined with its job details, for the review screen.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid application id" }, { status: 400 });
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  const application = await db
    .collection("applications")
    .findOne({ _id: new ObjectId(id), userId });

  if (!application) {
    return NextResponse.json(
      { error: "Application not found" },
      { status: 404 }
    );
  }

  const [job, resumeDoc] = await Promise.all([
    db.collection("jobs").findOne({ _id: application.jobId }),
    db.collection("resumes").findOne({ userId }),
  ]);

  const gap =
    job && resumeDoc?.text
      ? skillGap(
          extractSkills(resumeDoc.text),
          extractSkills(`${job.title} ${job.description}`)
        )
      : { have: [], missing: [] };

  return NextResponse.json({
    application: {
      id: application._id.toString(),
      status: application.status,
      coverLetter: application.coverLetter || "",
      resumeTips: (application.resumeTips as string[] | undefined) || [],
      interviewPrep:
        (application.interviewPrep as
          | { question: string; tip: string }[]
          | undefined) || [],
      skillGap: gap,
      job: job
        ? {
            title: job.title,
            company: job.company,
            location: job.location,
            applyUrl: job.applyUrl,
          }
        : null,
    },
  });
}

// PATCH: save edits to the cover letter, and/or confirm the application as sent.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid application id" }, { status: 400 });
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  const { coverLetter, confirm } = await req.json();

  const update: Record<string, unknown> = {};
  if (typeof coverLetter === "string") {
    update.coverLetter = coverLetter;
  }
  if (confirm) {
    update.status = "applied";
    update.appliedAt = new Date();
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const result = await db
    .collection("applications")
    .updateOne({ _id: new ObjectId(id), userId }, { $set: update });

  if (result.matchedCount === 0) {
    return NextResponse.json(
      { error: "Application not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ message: "Updated" });
}
