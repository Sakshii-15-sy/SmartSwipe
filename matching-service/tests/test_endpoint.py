"""End-to-end test of the /match endpoint using the fake embedder (no model download)."""
import os
import sys

os.environ["SMARTSWIPE_FAKE_EMBED"] = "1"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient  # noqa: E402

import app as service  # noqa: E402

c = TestClient(service.app)

body = {
    "resume_text": "Python SQL Power BI data analyst dashboards",
    "jobs": [
        {"id": "a", "description": "Data Analyst. SQL Power BI Python dashboards"},
        {"id": "b", "description": "Frontend developer. React CSS JavaScript"},
    ],
    "liked_texts": [],
    "skipped_texts": [],
}

assert c.get("/health").json() == {"status": "ok"}

r = c.post("/match", json=body)
assert r.status_code == 200, r.text
res = r.json()["results"]
assert res[0]["id"] == "a" and res[0]["score"] > res[1]["score"], res
print("ok: ranks the matching job first")

r = c.post("/match", json={**body, "jobs": []})
assert r.json()["results"] == []
print("ok: empty job list")

body2 = {**body, "liked_texts": ["Frontend developer React CSS"] * 8,
         "skipped_texts": ["Data Analyst SQL Power BI"] * 8}
r = c.post("/match", json=body2).json()
assert r["learning"] == {"liked": 8, "skipped": 8}
assert r["results"][0]["id"] == "b", r
assert {x["id"]: x["resume_score"] for x in r["results"]}["a"] > {x["id"]: x["resume_score"] for x in r["results"]}["b"]
print("ok: swipes re-rank, displayed resume_score unchanged")

service.MATCH_API_KEY = "secret"
assert c.post("/match", json=body).status_code == 401
assert c.post("/match", json=body, headers={"x-api-key": "wrong"}).status_code == 401
assert c.post("/match", json=body, headers={"x-api-key": "secret"}).status_code == 200
assert c.get("/health").status_code == 200
print("ok: API key enforced on /match, /health stays open")
service.MATCH_API_KEY = ""
r = c.post("/embed", json={"texts": ["data analyst sql", "react developer"]})
assert r.status_code == 200, r.text
v = r.json()["vectors"]
assert len(v) == 2 and len(v[0]) == 384, (len(v), len(v[0]))
print("ok: /embed returns 384-number vectors")
print("ALL ENDPOINT TESTS PASSED")
