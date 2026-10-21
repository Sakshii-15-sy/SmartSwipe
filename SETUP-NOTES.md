# SmartSwipe: setup notes for this version

## What's new
1. **Swipe-learning ranking**: your last 25 likes and 25 skips nudge your profile (Rocchio-style) so the deck re-ranks every 5 swipes.
2. **Why this match**: match %, skills you have / are missing, "to learn" chips link to a YouTube tutorial search.
3. **Resume tips per job**: 3 tweaks, generated on the review screen.
4. **Freshness + trust badge**: "Posted 2 days ago" and a verified label.
5. **Interview prep**: unlocks after you mark an application as applied.

Also fixed: best match was at the bottom of the card stack, and swipes via the buttons could be saved twice.

## UI refresh (v8)
- New design system (colours, fonts, buttons) in `src/app/globals.css`; fonts are self-hosted in `src/fonts`, so no internet is needed to build or run.
- Cards show only: role, company, quick facts (Internship / Hybrid / experience), "What you'll do", "What they're asking for", skill fit, trust + freshness. The full description is behind "Details". The summary is made by rules in `src/lib/summarize.ts` (no AI call), so it can occasionally pick a weak line; the raw text is always in "Details".
- Drag shows Apply / Skip stamps; arrow keys work; desktop has a "how you fit" sidebar; phones get a bottom tab bar.
- `npm run test:logic` now includes the summarizer tests.

## Ranking now runs inside the website (v11)
Jobs and resumes are turned into vectors ahead of time and stored in MongoDB. The website ranks with them directly (`src/lib/ranking.ts`, checked against the Python version to 1e-16), so swipe-time ranking never waits on the Python service. The Python service is only used to embed a resume on upload.

## Run order (cmd, from the project folder)
1. `npm install --legacy-peer-deps` (only if you haven't already)
2. `npm run remove-samples` (once: deletes the fake sample jobs)
3. `npm run fetch-jobs` (re-run once so jobs get the new date / trust fields)
4. Terminal A: `cd matching-service` then `venv\Scripts\activate` then `pip install -r requirements.txt` (adds pymongo) then `uvicorn app:app --port 8000` (RESTART it)
5. Terminal B (project folder, venv on): `npm run embed-jobs` (gives every job its meaning vector; re-run after each fetch-jobs), then `npm run dev`
6. Re-upload your resume once so it gets its vector too.

You need `GROQ_API_KEY` in `.env.local` for the cover letter, resume tips and interview prep.

## Tests
- `npm run test:logic`
- `python matching-service/tests/test_ranking.py`

## Honest limitations
- Swipe-learning weights (1.5 liked, 0.75 skipped, full strength at 8 swipes) are untuned starting values.
- Match % is a heuristic: 60% skill overlap + 40% semantic similarity. It is not a hiring-probability score.
- "Free course" links are YouTube searches, not hand-picked courses.
- Trust labels: `ats` = Greenhouse/Lever company feed; `company` = Google result whose apply link is on the company's own domain; `aggregator` = anything else (shown as not company-verified).
- **Applications are NOT sent to companies.** "Confirm & mark as applied" only records status in your database. You apply on the company's site via the "Apply" button.
- Not live-tested from the build sandbox: Groq, SerpApi, Greenhouse/Lever calls, MongoDB queries, and the Python `/match` endpoint. Unit tests and the production build pass; test those once on your machine.
