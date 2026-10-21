import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";

// GET: list all of the current user's applications, newest first, joined
// with basic job info for display.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  const applications = await db
    .collection("applications")
    .find({ userId })
    .sort({ createdAt: -1 })
    .toArray();

  const jobIds = applications.map((a) => a.jobId);
  const jobs = await db
    .collection("jobs")
    .find({ _id: { $in: jobIds } })
    .toArray();
  const jobMap = new Map(jobs.map((j) => [j._id.toString(), j]));

  return NextResponse.json({
    applications: applications.map((a) => {
      const job = jobMap.get(a.jobId.toString());
      return {
        id: a._id.toString(),
        status: a.status,
        createdAt: a.createdAt,
        job: job
          ? { title: job.title, company: job.company, location: job.location }
          : null,
      };
    }),
  });
}
