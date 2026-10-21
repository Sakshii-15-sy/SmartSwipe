# Deploying SmartSwipe (all free)

You'll set up four things: **GitHub** (your code), **Render** (the Python matching service), **Vercel** (the website) and **GitHub Actions** (daily job fetching, already in the repo).
Do them in this order. Total time: about an hour, mostly waiting for builds.

## How the pieces fit (and why it stays fast for everyone)

* **Vercel** runs the website and does all the ranking, swipe-learning and match % itself. It is always on.
* **MongoDB** stores the users, jobs and swipes, plus a "meaning vector" for every job and every resume.
* **GitHub Actions** fetches new jobs every 3 days and gives each new job its vector.
* **Render** only turns a resume into its vector, once, when someone uploads one. If it is asleep, that upload takes up to a minute the first time. Browsing and swiping never wait on it.

## 0\. Make two random secrets

Run this twice in cmd and keep both results in a notepad:

&#x20;   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"


* first result = 2a2a079475b981dcff65d6674b2c955ffca0b88dce17cc8c



* second result = 5980de9573b358d938cc42b338c4970bcc27c0761d464cc0



## 1\. Allow Vercel to reach MongoDB

MongoDB Atlas -> Network Access -> Add IP Address -> **Allow access from anywhere** (0.0.0.0/0) -> Confirm.
(Vercel doesn't have a fixed IP, so this is required.)

## 2\. Put the code on GitHub

1. On github.com create a **new empty repository** called `smartswipe` (Private is fine). Don't add a README.
2. In cmd, inside the project folder (the one with `package.json`):

git init
       git add .
       git status


   Check that `.env.local` is **not** in the list. It must never be uploaded.

3. Then:

git commit -m "SmartSwipe"
       git branch -M main
       git remote add origin https://github.com/YOUR-USERNAME/smartswipe.git
       git push -u origin main


## 3\. Deploy the matching service (Render, free, no Docker)

Hugging Face now charges for Docker and Gradio Spaces on new free accounts, so we use **Render** instead. It runs Python directly. The service uses the light install (`requirements-light.txt`), which needs far less memory than the one on your laptop.

1. Sign up at render.com with your GitHub account.
2. **New** -> **Web Service** -> pick your `smartswipe` repo.
3. Fill in:

   * **Root Directory:** `matching-service`
   * **Runtime:** Python 3
   * **Build Command:** `pip install -r requirements-light.txt`
   * **Start Command:** `uvicorn app:app --host 0.0.0.0 --port $PORT`
   * **Instance Type:** Free
4. Under **Environment Variables** add:

   * `MATCH\_API\_KEY` = your second secret
   * `PYTHON\_VERSION` = `3.11.9`
5. Create the service and wait for the build (about 5 minutes).
6. Your service URL looks like `https://smartswipe-matching.onrender.com`. Open `/health` on it. You should see `{"status":"ok"}`.

If Render asks for a card for the free plan, skip this step. The app still works without the matching service: cards show a match % based on your skills, ordered newest-first, and swipe-learning is off. Tell me and we'll find another way.

## 4\. Deploy the website (Vercel)

1. vercel.com -> sign up with GitHub -> **Add New** -> **Project** -> import `smartswipe`.
2. Open **Environment Variables** and add:

|Name|Value|
|-|-|
|`MONGODB\_URI`|same as your `.env.local`|
|`MONGODB\_DB`|`smartswipe`|
|`NEXTAUTH\_SECRET`|your first secret|
|`NEXTAUTH\_URL`|leave empty for now|
|`MATCHING\_SERVICE\_URL`|the Render URL from step 3 (no slash at the end)|
|`MATCH\_API\_KEY`|your second secret|
|`GROQ\_API\_KEY`|same as your `.env.local`|

3. Click **Deploy**. When it finishes you get a link like `https://smartswipe-xyz.vercel.app`.
4. Project **Settings** -> **Environment Variables** -> set `NEXTAUTH\_URL` to that exact link (`https://...`, no slash at the end) -> **Deployments** -> the latest one -> **Redeploy**.

## 5\. Daily job fetching (GitHub Actions)

Repo -> Settings -> Secrets and variables -> Actions -> New repository secret. Add:

* `MONGODB\_URI`
* `SERPAPI\_KEY`

Then open the **Actions** tab -> **Fetch Jobs** -> **Run workflow** once. It fetches jobs, then the "Embed new jobs" step gives each one its vector (about 3-5 minutes the first time). Check both steps are green. After that it runs by itself every 3 days (that keeps you inside SerpApi's free 100 searches a month).

Jobs you fetched earlier on your laptop get their vectors in this first run too.

## 6\. Open it on your phone

Open your Vercel link in Chrome on your phone, sign up, upload a resume, swipe.
To install it: Chrome menu (three dots) -> **Add to Home screen**. It opens full screen like an app.

## Updating it later

Edit the code on your laptop, then:

&#x20;   git add .
    git commit -m "what you changed"
    git push


Vercel rebuilds by itself in about a minute and the same link shows the new version. A bad update can be rolled back in Vercel -> Deployments -> pick an older one -> Promote.
The matching service redeploys from GitHub on every push too.

## Things to know before your demo

* **Swiping never depends on Render.** The only thing that can be slow is the first resume upload after Render has been idle (up to a minute). The app wakes Render when someone signs in, so this is rare. If a resume is saved while Render is asleep, the deck retries by itself on the next load, and until then shows newest jobs first.
* A job only joins the ranking once it has its vector, so a job added minutes ago can appear below the ranked ones until the next embed step runs.
* Render's free plan has 750 hours a month. Don't add an uptime monitor that keeps it awake all month; you don't need one now.
* Vercel's free plan is for personal / non-commercial use. A college project is fine.
* Not tested from where this was built: the Render build, the real model download, and the Vercel deploy. The matching endpoint itself was tested with a stand-in model. If a build fails, copy the red error text and send it over.

## Optional: Android app (Capacitor)

Only after the Vercel link works. In `capacitor.config.ts` put your Vercel link in `server.url`, then:

&#x20;   npx cap sync android
    npx cap open android


Build the APK in Android Studio. "Add to Home screen" gives a similar result without any of this.

