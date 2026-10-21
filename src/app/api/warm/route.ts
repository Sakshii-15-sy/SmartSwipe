import { NextResponse } from "next/server";

export const maxDuration = 60;

const MATCHING_SERVICE_URL =
  process.env.MATCHING_SERVICE_URL || "http://localhost:8000";

// Free hosts put the matching service to sleep when it's idle, and waking it
// takes up to a minute. The app calls this as soon as someone signs in, so the
// service is awake by the time they open the swipe deck.
export async function GET() {
  try {
    const res = await fetch(`${MATCHING_SERVICE_URL}/health`, {
      signal: AbortSignal.timeout(55000),
      cache: "no-store",
    });
    return NextResponse.json({ awake: res.ok });
  } catch {
    return NextResponse.json({ awake: false });
  }
}
