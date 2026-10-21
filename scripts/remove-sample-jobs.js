// Run with: npm run remove-samples
// Deletes the fake sample jobs created by `npm run seed` (anything with an
// example.com apply link, or source "sample") so only real listings remain.
// Applications/swipes that reference them are left alone.

require("dotenv").config({ path: ".env.local" });
const { MongoClient } = require("mongodb");

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in .env.local");
    process.exit(1);
  }
  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "smartswipe");

  const result = await db.collection("jobs").deleteMany({
    $or: [
      { source: "sample" },
      { applyUrl: { $regex: "^https?://(www\\.)?example\\.com" } },
    ],
  });
  console.log(`Removed ${result.deletedCount} sample job(s).`);
  await client.close();
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
