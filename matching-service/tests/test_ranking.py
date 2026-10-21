"""Run with:  python tests/test_ranking.py   (needs only numpy)"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import numpy as np
from ranking import build_profile, score_jobs, FULL_STRENGTH_AT

def order(scores):  # job indexes best-first
    return [int(i) for i in np.argsort(-scores)]

# 3D toy "meaning space": axis0 = backend/data, axis1 = frontend, axis2 = sales
resume = np.array([1.0, 0.0, 0.0])
jobs = np.array([
    [0.9, 0.3, 0.0],   # 0: mostly like the resume
    [0.5, 0.8, 0.0],   # 1: frontend-ish, some overlap with the resume
    [0.1, 0.0, 1.0],   # 2: sales, unrelated
])
none = np.zeros((0, 3))

# 1) No swipes -> ranking is exactly resume similarity
learned, plain = score_jobs(resume, jobs, none, none)
assert np.allclose(learned, plain), "with no swipes, learned == resume score"
assert order(learned) == [0, 1, 2], order(learned)
print("ok: no swipes -> pure resume ranking", order(learned))

# 2) User keeps liking frontend-style jobs -> frontend job overtakes
liked = np.array([[0.4, 0.9, 0.0]] * FULL_STRENGTH_AT)
learned2, plain2 = score_jobs(resume, jobs, liked, none)
assert order(learned2)[0] == 1, order(learned2)
assert np.allclose(plain, plain2), "displayed resume score must not move"
print("ok: liking frontend jobs promotes job 1 ->", order(learned2))

# 3) Learning is gradual: 1 like moves things less than 8 likes
one_like = score_jobs(resume, jobs, liked[:1], none)[0]
gap_one = one_like[1] - one_like[0]
gap_full = learned2[1] - learned2[0]
assert gap_full > gap_one, (gap_one, gap_full)
print("ok: more swipes -> stronger effect (%.3f -> %.3f)" % (gap_one, gap_full))

# 4) Skipping pushes similar jobs down
skipped = np.array([[0.9, 0.3, 0.0]] * FULL_STRENGTH_AT)   # skips job-0-like
learned3, _ = score_jobs(resume, jobs, none, skipped)
assert learned3[0] < score_jobs(resume, jobs, none, none)[0][0]
print("ok: skipping job-0-like roles lowers job 0's score")

# 5) Profile is a unit vector, and zero vectors don't crash
p = build_profile(resume, liked, skipped)
assert abs(np.linalg.norm(p) - 1.0) < 1e-9
build_profile(np.zeros(3), none, none)
score_jobs(resume, np.zeros((0, 3)), none, none)
print("ok: unit profile; empty / zero inputs are safe")
print("ALL RANKING TESTS PASSED")
