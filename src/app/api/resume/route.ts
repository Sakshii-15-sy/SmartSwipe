import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { extractText, getDocumentProxy } from "unpdf";
import { getDb } from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { embedTexts } from "@/lib/embedding-client";

// Embedding may have to wake a sleeping free host (up to about a minute).
export const maxDuration = 60;

// GET: return the current user's stored resume text (if any)
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const db = await getDb();
  const resume = await db
    .collection("resumes")
    .findOne({ userId: (session.user as { id: string }).id });

  if (!resume) {
    return NextResponse.json({ resume: null });
  }

  return NextResponse.json({
    resume: {
      fileName: resume.fileName,
      text: resume.text,
      updatedAt: resume.updatedAt,
    },
  });
}

// POST: upload (or re-upload) a resume PDF — parses it and stores/updates
// the extracted text for the signed-in user.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("resume") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    if (file.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Only PDF files are supported" },
        { status: 400 }
      );
    }

    const MAX_SIZE = 5 * 1024 * 1024; // 5MB
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "File is too large (max 5MB)" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = new Uint8Array(arrayBuffer);

    const pdf = await getDocumentProxy(buffer);
    const { text: extracted } = await extractText(pdf, { mergePages: true });
    const text = extracted?.trim();

    if (!text) {
      return NextResponse.json(
        { error: "Couldn't extract any text from this PDF. Try a different file." },
        { status: 422 }
      );
    }

    const db = await getDb();
    const userId = (session.user as { id: string }).id;

    // Turn the resume into an embedding so jobs can be ranked against it.
    // If the matching service is asleep and doesn't answer in time, the resume
    // is still saved; the deck tries again the next time it loads.
    const vectors = await embedTexts([text.slice(0, 6000)], 55000);
    const embedding = vectors?.[0];

    await db.collection("resumes").updateOne(
      { userId },
      {
        $set: {
          userId,
          fileName: file.name,
          text,
          updatedAt: new Date(),
          ...(embedding ? { embedding } : {}),
        },
        // A new resume must never keep the old resume's embedding.
        ...(embedding ? {} : { $unset: { embedding: "" } }),
      },
      { upsert: true }
    );

    return NextResponse.json({
      message: "Resume uploaded and parsed successfully",
      fileName: file.name,
      textPreview: text.slice(0, 300),
    });
  } catch (err) {
    console.error("Resume upload error:", err);
    return NextResponse.json(
      { error: "Something went wrong while processing the resume" },
      { status: 500 }
    );
  }
}
