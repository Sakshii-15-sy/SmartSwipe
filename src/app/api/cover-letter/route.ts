import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { describeGroqError, groqChat, groqConfigured } from "@/lib/groq";
import { loadApplicationContext } from "@/lib/application-context";

// POST: generate (or regenerate) a cover letter draft for an application.
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  if (!groqConfigured()) {
    return NextResponse.json(
      {
        error:
          "Cover letter generation isn't configured yet — GROQ_API_KEY is missing from .env.local. Get a free key at console.groq.com.",
      },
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

  const prompt = `Write a concise, professional cover letter (250-350 words) for the following job application.

Job title: ${ctx.job.title}
Company: ${ctx.job.company}
Job description: ${ctx.job.description.slice(0, 1500)}

Candidate's resume:
${ctx.resumeText.slice(0, 2000)}

Write in first person, as the candidate. Highlight relevant skills and experience from the resume that match the job description. Keep the tone professional but warm — not overly formal or generic. Do not invent experience that isn't in the resume. Do not include a header/address block — just the letter body, starting with "Dear Hiring Manager," and ending with a sign-off.`;

  try {
    const coverLetter = await groqChat({
      system:
        "You are a helpful assistant that writes tailored, honest cover letters based only on the candidate's actual resume content.",
      user: prompt,
      maxTokens: 600,
      temperature: 0.7,
    });

    await db.collection("applications").updateOne(
      { _id: ctx.applicationId },
      { $set: { coverLetter, status: "draft", generatedAt: new Date() } }
    );

    return NextResponse.json({ coverLetter });
  } catch (err) {
    console.error("Cover letter generation failed:", err);
    const { message, status } = describeGroqError(err);
    return NextResponse.json({ error: message }, { status });
  }
}
