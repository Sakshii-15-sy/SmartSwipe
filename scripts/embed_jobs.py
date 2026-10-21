"""
Adds an embedding (a 384-number meaning vector) to every job that doesn't have
one yet, and stores it in MongoDB. The website ranks jobs with these stored
vectors, so it never has to wait for an AI model while someone is swiping.

Runs automatically after the daily job fetch (see .github/workflows/fetch-jobs.yml).
To run it yourself (from the project folder, with the matching-service venv on):

    pip install -r matching-service/requirements.txt
    python scripts/embed_jobs.py

Reads MONGODB_URI / MONGODB_DB from the environment or from .env.local.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "matching-service"))

BATCH = 32


def load_env_file(path):
    """Tiny .env reader so no extra dependency is needed."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def job_text(job):
    # Must match jobText() in src/app/api/jobs/route.ts.
    return f"{job.get('title', '')}. {job.get('description') or ''}"[:1200]


def main():
    load_env_file(os.path.join(ROOT, ".env.local"))
    uri = os.environ.get("MONGODB_URI")
    if not uri:
        sys.exit("MONGODB_URI not found (set it, or put it in .env.local)")

    from pymongo import MongoClient

    from embedder import encode_texts

    db = MongoClient(uri)[os.environ.get("MONGODB_DB", "smartswipe")]
    jobs = db["jobs"]

    todo = list(
        jobs.find(
            {"active": {"$ne": False}, "embedding": {"$exists": False}},
            {"title": 1, "description": 1},
        )
    )
    if not todo:
        print("All active jobs already have embeddings.")
        return

    print(f"Embedding {len(todo)} job(s)...")
    done = 0
    for i in range(0, len(todo), BATCH):
        chunk = todo[i : i + BATCH]
        vectors = encode_texts([job_text(j) for j in chunk])
        for job, vec in zip(chunk, vectors):
            jobs.update_one(
                {"_id": job["_id"]},
                {"$set": {"embedding": [round(float(x), 5) for x in vec]}},
            )
            done += 1
        print(f"  {done}/{len(todo)}")
    print("Done.")


if __name__ == "__main__":
    main()
