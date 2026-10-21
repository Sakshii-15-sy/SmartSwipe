import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { describeGroqError, groqChat, groqConfigured } from "@/lib/groq";
import { loadApplicationContext } from "@/lib/application-context";
import { parseQuestions } from "@/lib/parse";

// POST: generate likely interview questions (with answering tips) for a job
// the user has applied to.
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

  const prompt = `Write 6 interview questions this candidate is likely to be asked for the job below: 3 technical or role-specific questions based on the job description, then 3 behavioral questions.
After each question add one short line explaining how to approach a strong answer.

Use exactly this format, with no introduction and no closing remarks:
Q1: <question>
Tip: <how to approach it>
Q2: <question>
Tip: <how to approach it>
(and so on up to Q6)

Job title: ${ctx.job.title}
Company: ${ctx.job.company}
Job description: ${ctx.job.description.slice(0, 1500)}

Candidate's resume (for context, to keep questions relevant to their level):
${ctx.resumeText.slice(0, 1200)}`;

  try {
    const raw = await groqChat({
      system:
        "You are an experienced interviewer who writes realistic, role-specific interview questions.",
      user: prompt,
      maxTokens: 900,
      temperature: 0.6,
    });

    const questions = parseQuestions(raw, 6);
    if (questions.length === 0) {
      return NextResponse.json(
        { error: "The AI returned something unusable. Try again." },
        { status: 502 }
      );
    }

    await db.collection("applications").updateOne(
      { _id: ctx.applicationId },
      { $set: { interviewPrep: questions, interviewGeneratedAt: new Date() } }
    );
    return NextResponse.json({ questions });
  } catch (err) {
    console.error("Interview prep failed:", err);
    const { message, status } = describeGroqError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
