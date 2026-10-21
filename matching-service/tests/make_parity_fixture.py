"""
Writes scripts/tests/fixtures/ranking-parity.json: random vectors plus the
scores the PYTHON ranking produces for them. scripts/tests/test-ranking.ts
then checks the TypeScript port gives the same numbers.

Run (needs numpy):  python matching-service/tests/make_parity_fixture.py
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
from ranking import score_jobs  # noqa: E402

rng = np.random.default_rng(7)
DIM = 16


def vecs(n):
    return rng.normal(size=(n, DIM))


cases = []
for n_liked, n_skipped in [(0, 0), (3, 0), (0, 5), (8, 8), (20, 2), (1, 1)]:
    resume, jobs, liked, skipped = vecs(1)[0], vecs(12), vecs(n_liked), vecs(n_skipped)
    learned, plain = score_jobs(resume, jobs, liked, skipped)
    cases.append(
        {
            "resume": resume.tolist(),
            "jobs": jobs.tolist(),
            "liked": liked.tolist(),
            "skipped": skipped.tolist(),
            "learned": learned.tolist(),
            "plain": plain.tolist(),
        }
    )

out = os.path.join(HERE, "..", "..", "scripts", "tests", "fixtures", "ranking-parity.json")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w") as f:
    json.dump(cases, f)
print("wrote", os.path.normpath(out), f"({len(cases)} cases)")
