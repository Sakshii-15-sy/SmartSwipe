import { Db, ObjectId } from "mongodb";
import { extractSkills, skillGap } from "@/lib/skills";

export interface ApplicationContext {
  applicationId: ObjectId;
  job: {
    title: string;
    company: string;
    location: string;
    description: string;
    applyUrl: string;
  };
  resumeText: string;
  haveSkills: string[];
  missingSkills: string[];
}

type Loaded =
  | { ok: true; ctx: ApplicationContext }
  | { ok: false; error: string; status: number };

/**
 * Loads everything the AI routes need for one application: the job, the
 * user's resume, and which of the job's skills the resume does / doesn't
 * mention. Also makes sure the application belongs to the signed-in user.
 */
export async function loadApplicationContext(
  db: Db,
  applicationId: string,
  userId: string
): Promise<Loaded> {
  if (!applicationId || !ObjectId.isValid(applicationId)) {
    return { ok: false, error: "A valid applicationId is required", status: 400 };
  }

  const application = await db
    .collection("applications")
    .findOne({ _id: new ObjectId(applicationId), userId });
  if (!application) {
    return { ok: false, error: "Application not found", status: 404 };
  }

  const [job, resumeDoc] = await Promise.all([
    db.collection("jobs").findOne({ _id: application.jobId }),
    db.collection("resumes").findOne({ userId }),
  ]);

  if (!job) {
    return { ok: false, error: "This job listing is no longer available", status: 404 };
  }
  if (!resumeDoc?.text) {
    return { ok: false, error: "Upload a resume first", status: 400 };
  }

  const gap = skillGap(
    extractSkills(resumeDoc.text),
    extractSkills(`${job.title} ${job.description}`)
  );

  return {
    ok: true,
    ctx: {
      applicationId: application._id,
      job: {
        title: job.title,
        company: job.company,
        location: job.location,
        description: job.description || "",
        applyUrl: job.applyUrl,
      },
      resumeText: resumeDoc.text,
      haveSkills: gap.have,
      missingSkills: gap.missing,
    },
  };
}
