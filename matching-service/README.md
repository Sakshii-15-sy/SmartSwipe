# SmartSwipe matching service

Ranks jobs against a resume with sentence embeddings (all-MiniLM-L6-v2) and
learns from the user's swipes. See `DEPLOY.md` in the main repo.

- Local: `pip install -r requirements.txt` then `uvicorn app:app --port 8000`
- Free host (Render): `pip install -r requirements-light.txt`, start with
  `uvicorn app:app --host 0.0.0.0 --port $PORT`
