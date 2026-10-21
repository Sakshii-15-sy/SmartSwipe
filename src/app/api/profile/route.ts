import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";

// GET: return the current user's saved preferred location, if any.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id;
  const db = await getDb();
  const profile = await db.collection("profiles").findOne({ userId });

  return NextResponse.json({ location: profile?.location || "" });
}

// POST: save/update the user's preferred job location.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { location } = await req.json();
  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  await db.collection("profiles").updateOne(
    { userId },
    { $set: { userId, location: (location || "").trim(), updatedAt: new Date() } },
    { upsert: true }
  );

  return NextResponse.json({ message: "Location saved" });
}
