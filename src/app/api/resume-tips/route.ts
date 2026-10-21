import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { describeGroqError, groqChat, groqConfigured } from "@/lib/groq";
import { loadApplicationContext } from "@/lib/application-context";
import { parseBullets } from "@/lib/parse";

// POST: suggest 2-3 tweaks to the user's resume for ONE specific job.
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (!groqConfigured()) {
    return NextResponse.json(
      { error: "AI features aren't configured — GROQ_API_KEY is missing from .env.local." },
      { status: 503 }
    );
  }

  const { applicationId } = await req.json();
  const userId = (session.user as { id: string }).id;
  const db = await getDb();

  const loaded = await loadApplicationContext(db, applicationId, userId);
  if (!loaded.ok) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  const { ctx } = loaded;

  const missing = ctx.missingSkills.length
    ? ctx.missingSkills.join(", ")
    : "none detected";

  const prompt = `Suggest exactly 3 specific, actionable changes the candidate could make to their resume to fit this job better.

Rules:
- Only build on experience that actually appears in the resume.
- NEVER suggest claiming a skill or experience the candidate doesn't have. If the job asks for a skill that is missing from the resume, suggest learning it, or reframing closely related work they have really done.
- Each tweak is one or two sentences and starts with a verb (e.g. "Add...", "Move...", "Quantify...").
- Output exactly 3 lines, each starting with "- ". No introduction and no closing remarks.

Job title: ${ctx.job.title}
Company: ${ctx.job.company}
Job description: ${ctx.job.description.slice(0, 1500)}
Skills the job mentions that the resume does not: ${missing}

Candidate's resume:
${ctx.resumeText.slice(0, 2000)}`;

  try {
    const raw = await groqChat({
      system:
        "You are a practical, honest career coach who gives resume advice grounded only in what the candidate has really done.",
      user: prompt,
      maxTokens: 400,
      temperature: 0.5,
    });

    const tips = parseBullets(raw, 3);
    if (tips.length === 0) {
      return NextResponse.json(
        { error: "The AI returned something unusable. Try again." },
        { status: 502 }
      );
    }

    await db.collection("applications").updateOne(
      { _id: ctx.applicationId },
      { $set: { resumeTips: tips, tipsGeneratedAt: new Date() } }
    );
    return NextResponse.json({ tips });
  } catch (err) {
    console.error("Resume tips failed:", err);
    const { message, status } = describeGroqError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
