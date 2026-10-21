"""
Turns text into unit-length embedding vectors (all-MiniLM-L6-v2, 384 numbers).
Shared by the web service (app.py) and the job-embedding script
(scripts/embed_jobs.py) so both always use exactly the same model.
"""

import hashlib
import os

import numpy as np

MODEL_NAME = "all-MiniLM-L6-v2"
EMBED_DIM = 384


def _load_backend():
    """
    Returns a function that turns a list of texts into unit-length vectors.

    - sentence-transformers if it's installed (what you run locally);
    - otherwise fastembed, which runs the same model through ONNX and needs
      far less memory, so it fits free hosts (see requirements-light.txt);
    - SMARTSWIPE_FAKE_EMBED=1 swaps in a tiny word-hash embedder so the
      endpoint can be tested without downloading a model.
    """
    if os.environ.get("SMARTSWIPE_FAKE_EMBED") == "1":
        import re

        def fake(texts):
            out = np.zeros((len(texts), EMBED_DIM))
            for i, t in enumerate(texts):
                for w in re.findall(r"[a-z0-9+#.]+", t.lower()):
                    out[i, int(hashlib.md5(w.encode()).hexdigest(), 16) % EMBED_DIM] += 1
            norms = np.linalg.norm(out, axis=1, keepdims=True)
            return out / np.clip(norms, 1e-9, None)

        return fake

    try:
        from sentence_transformers import SentenceTransformer

        st_model = SentenceTransformer(MODEL_NAME)  # ~80MB download first time
        return lambda texts: st_model.encode(
            texts, batch_size=32, normalize_embeddings=True
        )
    except ImportError:
        from fastembed import TextEmbedding

        fe_model = TextEmbedding(model_name=f"sentence-transformers/{MODEL_NAME}")

        def encode(texts):
            vecs = np.array(list(fe_model.embed(texts)), dtype=float)
            norms = np.linalg.norm(vecs, axis=1, keepdims=True)
            return vecs / np.clip(norms, 1e-9, None)

        return encode




_encode = None


def encode_texts(texts):
    """Loads the model on first use, then reuses it."""
    global _encode
    if _encode is None:
        _encode = _load_backend()
    return _encode(texts)
