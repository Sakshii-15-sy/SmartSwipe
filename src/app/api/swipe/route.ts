import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";

// POST: record a swipe (left = reject, right = interested).
// A right swipe also creates a placeholder application record that
// Phase 6 (cover letter generation) will fill in.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { jobId, direction } = await req.json();

  if (!jobId || !["left", "right"].includes(direction)) {
    return NextResponse.json(
      { error: "jobId and a valid direction (left/right) are required" },
      { status: 400 }
    );
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  await db.collection("swipes").insertOne({
    userId,
    jobId: new ObjectId(jobId),
    direction,
    createdAt: new Date(),
  });

  let applicationId: string | null = null;

  if (direction === "right") {
    const result = await db.collection("applications").insertOne({
      userId,
      jobId: new ObjectId(jobId),
      status: "pending_cover_letter", // Phase 6 fills this in
      createdAt: new Date(),
    });
    applicationId = result.insertedId.toString();
  }

  return NextResponse.json({ message: "Swipe recorded", applicationId });
}
