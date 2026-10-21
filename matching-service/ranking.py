"""
Swipe-learning ranking (pure numpy, no ML model needed).

This is the Rocchio relevance-feedback idea from information retrieval:
start from the user's resume vector, then move it TOWARD the average of the
jobs they liked (swiped right) and AWAY from the average of the jobs they
skipped (swiped left). Jobs are then ranked by cosine similarity to that
adjusted "taste" vector instead of to the raw resume.

The more the user swipes, the harder the nudge: with no swipes the ranking is
pure resume matching; after FULL_STRENGTH_AT swipes of a kind, that signal
reaches its full weight.
"""

import numpy as np

# How hard each signal can pull the profile, relative to the resume (= 1.0).
# These are starting values, not tuned on real user data: once someone has
# swiped consistently, what they actually like should be able to outweigh
# what their resume says, so a fully-confident like signal pulls harder
# (1.5x) than the resume anchor.
LIKED_MAX_WEIGHT = 1.5
SKIPPED_MAX_WEIGHT = 0.75  # skips push away more gently than likes pull: you
                           # may skip a good job just because the timing is off
FULL_STRENGTH_AT = 8       # swipes of one kind needed to reach the max weight


def _unit(v: np.ndarray) -> np.ndarray:
    n = np.linalg.norm(v)
    return v / n if n > 0 else v


def _strength(count: int) -> float:
    return min(1.0, count / FULL_STRENGTH_AT)


def build_profile(
    resume_vec: np.ndarray,
    liked_vecs: np.ndarray,
    skipped_vecs: np.ndarray,
) -> np.ndarray:
    """Resume vector nudged toward liked jobs and away from skipped ones."""
    profile = _unit(resume_vec).astype(np.float64)

    if len(liked_vecs) > 0:
        liked_dir = _unit(np.mean(liked_vecs, axis=0))
        profile = profile + LIKED_MAX_WEIGHT * _strength(len(liked_vecs)) * liked_dir

    if len(skipped_vecs) > 0:
        skipped_dir = _unit(np.mean(skipped_vecs, axis=0))
        profile = profile - SKIPPED_MAX_WEIGHT * _strength(len(skipped_vecs)) * skipped_dir

    return _unit(profile)


def cosine_scores(query: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    """Cosine similarity of one vector against every row of a matrix."""
    if len(matrix) == 0:
        return np.zeros(0)
    q = _unit(query)
    norms = np.linalg.norm(matrix, axis=1)
    norms[norms == 0] = 1.0
    return (matrix / norms[:, None]) @ q


def score_jobs(
    resume_vec: np.ndarray,
    job_vecs: np.ndarray,
    liked_vecs: np.ndarray,
    skipped_vecs: np.ndarray,
):
    """
    Returns (learned_scores, resume_scores):
      learned_scores - similarity to the swipe-adjusted profile (used to RANK)
      resume_scores  - similarity to the plain resume (used to explain the
                       match to the user, so the shown % doesn't jump around
                       as their taste profile shifts)
    """
    profile = build_profile(resume_vec, liked_vecs, skipped_vecs)
    return cosine_scores(profile, job_vecs), cosine_scores(resume_vec, job_vecs)
