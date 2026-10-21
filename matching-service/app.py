"""
SmartSwipe matching service

A small FastAPI service. The website uses its /embed endpoint to turn a resume
into an embedding when it is uploaded; ranking at swipe time now happens in the
website itself, using embeddings stored in the database (see src/lib/ranking.ts).
/match is kept for local experiments. It:
  1. turns the resume and each job into an embedding (a vector that captures
     meaning) with `sentence-transformers` — free, local, no API key;
  2. learns from the user's swipes (see ranking.py): the resume vector is
     nudged toward jobs they liked and away from jobs they skipped;
  3. ranks jobs by similarity to that adjusted vector.

Run locally with:
    pip install -r requirements.txt
    uvicorn app:app --reload --port 8000
"""

import hashlib
import hmac
import os

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel

from embedder import EMBED_DIM, encode_texts
from ranking import score_jobs

app = FastAPI(title="SmartSwipe Matching Service")

# When deployed, this service is reachable from the internet. If MATCH_API_KEY
# is set, /match only answers requests that send the same key in an
# `x-api-key` header (the web app does). Unset locally, so nothing changes
# on your own machine.
MATCH_API_KEY = os.environ.get("MATCH_API_KEY", "")


def require_key(x_api_key: str = Header(default="")):
    if MATCH_API_KEY and not hmac.compare_digest(x_api_key, MATCH_API_KEY):
        raise HTTPException(status_code=401, detail="Invalid API key")

# Embedding cache: the same job text gets embedded again every time the deck
# is re-ranked, and embedding is the slow part. Cache by text hash so
# re-ranking after a few swipes is near-instant.
_cache: dict[str, np.ndarray] = {}
MAX_CACHE_ENTRIES = 5000


def embed(texts: list[str]) -> np.ndarray:
    """Embeds texts (using the cache), returning one row per input text."""
    if not texts:
        return np.zeros((0, EMBED_DIM))

    keys = [hashlib.sha1(t.encode("utf-8")).hexdigest() for t in texts]

    to_encode: dict[str, str] = {}
    for key, text in zip(keys, texts):
        if key not in _cache and key not in to_encode:
            to_encode[key] = text

    fresh: dict[str, np.ndarray] = {}
    if to_encode:
        vectors = encode_texts(list(to_encode.values()))
        fresh = dict(zip(to_encode.keys(), vectors))

    if len(_cache) + len(fresh) > MAX_CACHE_ENTRIES:
        _cache.clear()
    _cache.update(fresh)

    # Build the result from cache + fresh so a cache clear can't lose rows.
    return np.array([fresh[k] if k in fresh else _cache[k] for k in keys])


class JobInput(BaseModel):
    id: str
    description: str  # the app sends "<title>. <description>"


class MatchRequest(BaseModel):
    resume_text: str
    jobs: list[JobInput]
    liked_texts: list[str] = []    # jobs the user swiped right on (recent)
    skipped_texts: list[str] = []  # jobs the user swiped left on (recent)


class MatchResult(BaseModel):
    id: str
    score: float         # similarity to the swipe-adjusted profile (ranking)
    resume_score: float  # similarity to the plain resume (shown to the user)


class Learning(BaseModel):
    liked: int
    skipped: int


class MatchResponse(BaseModel):
    results: list[MatchResult]
    learning: Learning


@app.post("/match", response_model=MatchResponse, dependencies=[Depends(require_key)])
def match(request: MatchRequest):
    learning = Learning(
        liked=len(request.liked_texts), skipped=len(request.skipped_texts)
    )
    if not request.jobs:
        return MatchResponse(results=[], learning=learning)

    resume_vec = embed([request.resume_text])[0]
    job_vecs = embed([j.description for j in request.jobs])
    liked_vecs = embed(request.liked_texts)
    skipped_vecs = embed(request.skipped_texts)

    learned, plain = score_jobs(resume_vec, job_vecs, liked_vecs, skipped_vecs)

    results = [
        MatchResult(
            id=job.id,
            score=round(float(learned[i]), 4),
            resume_score=round(float(plain[i]), 4),
        )
        for i, job in enumerate(request.jobs)
    ]
    results.sort(key=lambda r: r.score, reverse=True)
    return MatchResponse(results=results, learning=learning)


class EmbedRequest(BaseModel):
    texts: list[str]


class EmbedResponse(BaseModel):
    vectors: list[list[float]]


@app.post("/embed", response_model=EmbedResponse, dependencies=[Depends(require_key)])
def embed_endpoint(request: EmbedRequest):
    """Embeds texts (used when a resume is uploaded). Capped to keep requests small."""
    texts = [t[:6000] for t in request.texts[:20]]
    vectors = embed(texts)
    return EmbedResponse(vectors=[[round(float(x), 6) for x in v] for v in vectors])


@app.get("/health")
def health():
    return {"status": "ok"}
