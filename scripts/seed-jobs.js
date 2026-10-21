// Run with: node scripts/seed-jobs.js
// Inserts a handful of FAKE sample listings (example.com links) for offline
// testing only. Now that real jobs are collected by scripts/fetch-jobs.js,
// the swipe deck hides these by default so they never mix with real listings
// (set SHOW_SAMPLE_JOBS=true in .env.local to see them again), and
// `npm run remove-samples` deletes them from the database.

require("dotenv").config({ path: ".env.local" });
const { MongoClient } = require("mongodb");

const sampleJobs = [
  {
    title: "Frontend Developer Intern",
    company: "Notion",
    location: "Remote",
    description:
      "Work on our web app using React and TypeScript. Collaborate with designers to build polished, accessible UI components.",
    skills: ["React", "TypeScript", "Tailwind CSS", "Next.js"],
    applyUrl: "https://example.com/jobs/notion-frontend-intern",
    source: "sample",
    active: true,
    createdAt: new Date(),
  },
  {
    title: "Data Analyst",
    company: "Stripe",
    location: "Bangalore, India",
    description:
      "Analyze payment trends and build dashboards to support product decisions. SQL and Python experience preferred.",
    skills: ["SQL", "Python", "Data Visualization", "Excel"],
    applyUrl: "https://example.com/jobs/stripe-data-analyst",
    source: "sample",
    active: true,
    createdAt: new Date(),
  },
  {
    title: "Machine Learning Engineer Intern",
    company: "Hugging Face",
    location: "Remote",
    description:
      "Help build and evaluate NLP models. Experience with PyTorch and transformers is a plus.",
    skills: ["Python", "PyTorch", "NLP", "Machine Learning"],
    applyUrl: "https://example.com/jobs/huggingface-ml-intern",
    source: "sample",
    active: true,
    createdAt: new Date(),
  },
  {
    title: "Full Stack Developer",
    company: "Airbnb",
    location: "Remote",
    description:
      "Build features across our booking platform using React, Node.js, and GraphQL.",
    skills: ["React", "Node.js", "GraphQL", "MongoDB"],
    applyUrl: "https://example.com/jobs/airbnb-fullstack",
    source: "sample",
    active: true,
    createdAt: new Date(),
  },
  {
    title: "Product Design Intern",
    company: "Figma",
    location: "Remote",
    description:
      "Support the design team with user research, wireframes, and prototypes for new features.",
    skills: ["Figma", "UI/UX", "Prototyping"],
    applyUrl: "https://example.com/jobs/figma-design-intern",
    source: "sample",
    active: true,
    createdAt: new Date(),
  },
];

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in .env.local");
    process.exit(1);
  }

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "smartswipe");

  const result = await db.collection("jobs").insertMany(sampleJobs);
  console.log(`Inserted ${result.insertedCount} sample jobs.`);

  await client.close();
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
