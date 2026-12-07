# Hiring Radar

**Hiring Radar** is an autonomous, single-user Next.js application (App Router) designed to find, score, and surface hidden **LinkedIn hiring feed posts** (e.g. _"We're hiring a backend engineer, send your CV to..."_) rather than formal job board listings.

It is not a multi-user product. One deploy, one Google account, one Neon database, one SerpApi key. If someone else wants it, they clone the repo and bring their own keys. Two people on the same deploy would share the SerpApi quota and write into the same tables.

The live site is one person's job search. This README is the setup for the next person who clones it.

---

## What you get

- A dashboard of hiring posts with fit score, reason, and a drafted application email.
- A manual **Run Pipeline Now** button, plus a daily Vercel Cron at 01:15 UTC (07:00 Nepal time).
- Sign-in locked to one verified Google account (`OWNER_EMAIL`).
- A Settings page that the pipeline will not run without:
  - personal experience
  - skills
  - a ranking prompt (the 1–10 fit rubric)

Hiring detection, apply-link extraction, the JSON schema, and the email shape stay in code. Only the fit rubric is editable, so a prompt change cannot break saving posts.

---

## Free-tier budget

The defaults are sized for free tiers. Change them in `.env` and `queries.json` if your plan is different.

| Service | Typical free limit | What this app uses | What to watch |
| --- | --- | --- | --- |
| SerpApi | 250 searches / month | One search per query per run. `queries.json` has 7 queries and `MAX_QUERIES_PER_RUN` defaults to 7, so a daily run is about **210 searches / month**. | Set `MAX_QUERIES_PER_RUN=6` (about 180/month) if you want a larger spare. A second user on the same key will exhaust the month. |
| Gemini | About 1,500 requests / day on the free tier | Posts are scored **10 at a time**, so a normal day is 1–2 calls. | A bad ranking prompt still costs a call. The app refuses to run if Settings are empty, which avoids burning calls on a blank profile. |
| Neon Postgres | 0.5 GB on the free plan | Only confirmed hiring posts are stored. Rejected posts are a `SeenKey` row, pruned after 45 days. | Use the **pooled** connection string on Vercel. |
| Gmail SMTP | 500 emails / day | One digest to `MAIL_TO`. | Needs a Google App Password, not your normal Gmail password. |
| Vercel | Hobby serverless limits | One cron invocation a day. The route sets `maxDuration = 60`. | Hobby cron is once per day. The schedule in `vercel.json` is already daily. |

---

## How a run works

```
Settings gate
  personal experience, skills, and ranking prompt must be non-empty
        │
        ▼
SerpApi Google search
  queries.json, capped by MAX_QUERIES_PER_RUN
        │
        ▼
Dedupe
  LinkedIn activity IDs are 64-bit snowflakes; posted time is id >> 22
  Posts older than MAX_POST_AGE_DAYS are dropped
  Keys already in Post or SeenKey are skipped
        │
        ▼
Enrich
  Best-effort fetch of og:description (3.5s timeout)
        │
        ▼
Gemini
  System prompt = fixed rules + your ranking rubric + your profile and skills
  Structured JSON, validated with Zod
        │
        ▼
Save
  Hiring posts go to Post
  Everything else is a SeenKey so it is not scored again
        │
        ▼
Email
  Posts with fitScore >= MIN_SCORE that have not been emailed yet
  DRY_RUN writes out/preview.html and does not send
```

Search queries live in [`queries.json`](queries.json), not in Settings. The file shipped in the repo targets Nepal / Kathmandu backend, full-stack, and AI roles. Replace those strings with your city, your stack, and the job boards you care about before you spend SerpApi credit.

---

## Prerequisites

- Node.js 20 or 22
- A [Neon](https://neon.tech) Postgres database
- A [SerpApi](https://serpapi.com) key
- A [Gemini](https://aistudio.google.com) API key
- A Google account you will use as the only owner, plus a Google Cloud OAuth client
- A Gmail account with 2-Step Verification, if you want the digest email

---

## 1. Clone and install

```bash
git clone https://github.com/Bishes-Maharjan/hiring-radar.git
cd hiring-radar
npm install
```

---

## 2. Environment file

```bash
cp .env.example .env
```

Fill every value below. The app refuses to boot in normal mode if owner auth, `CRON_SECRET`, `SERPAPI_KEY`, or `GEMINI_API_KEY` is missing.

```env
DEMO_MODE="false"

# Pooled Neon URL. Include sslmode=require.
DATABASE_URL="postgresql://user:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require"

# The only Google account that can open the dashboard.
OWNER_EMAIL="you@gmail.com"
# openssl rand -base64 33
AUTH_SECRET="paste_a_long_random_string"
AUTH_GOOGLE_ID="your-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="your-client-secret"

SERPAPI_KEY="your_serpapi_key"
GEMINI_API_KEY="your_gemini_key"
GEMINI_MODEL="gemini-2.5-flash"

# Same value on Vercel. Vercel Cron sends it as Authorization: Bearer <CRON_SECRET>.
CRON_SECRET="another_long_random_string"

SMTP_USER="you@gmail.com"
SMTP_PASS="16_character_gmail_app_password"
MAIL_FROM="Hiring Radar <you@gmail.com>"
MAIL_TO="you@gmail.com"

SEARCH_NUM="20"
MAX_QUERIES_PER_RUN="6"
MAX_POST_AGE_DAYS="5"
MIN_SCORE="6"
ALWAYS_SEND="false"
DRY_RUN="true"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

Start with `DRY_RUN="true"`. The first runs then read [`fixtures/sample-results.json`](fixtures/sample-results.json) instead of SerpApi, and write the email to `out/preview.html` instead of sending it. Gemini is still called unless you are only clicking around seeded posts.

`DEMO_MODE="true"` is a public read-only showcase. It refuses to start if real SerpApi, Gemini, SMTP, cron, or Google client secrets are present. Leave it `"false"` for a personal deploy.

---

## 3. Google sign-in (one owner)

The dashboard does not use a shared password. [`src/lib/auth/oauth-check.ts`](src/lib/auth/oauth-check.ts) allows a sign-in only when all of these are true:

- the provider is Google
- Google says `email_verified` is true
- the email matches `OWNER_EMAIL` exactly (case-insensitive)

Anyone else sees "Access denied" on `/login`.

Create the OAuth client:

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Configure the OAuth consent screen. External is fine. Add your own Gmail as a test user while the app is in testing.
3. Create an OAuth client ID of type **Web application**.
4. Authorized JavaScript origins:
   - `http://localhost:3000`
   - `https://your-app.vercel.app` (after you know the URL)
5. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://your-app.vercel.app/api/auth/callback/google`
6. Copy the client ID into `AUTH_GOOGLE_ID` and the client secret into `AUTH_GOOGLE_SECRET`.
7. Set `OWNER_EMAIL` to that same Gmail address.

Generate `AUTH_SECRET` with:

```bash
openssl rand -base64 33
```

---

## 4. Database

In the Neon console, copy the **pooled** connection string into `DATABASE_URL`.

Push the schema (four tables: `Post`, `SeenKey`, `Run`, `Settings`):

```bash
npm run prisma:push
```

Do not point this at a database you share with another app. `db push` updates this schema in place.

`npm run seed` inserts a handful of sample Kathmandu posts and a sample run. The draft emails in that seed were written for the original author. Skip it if you want an empty dashboard. It does not fill Settings and it does not delete posts other than its own sample keys.

`npm run seed:demo` wipes posts, runs, seen keys, and settings. It exits immediately unless `DEMO_MODE=true`, so it will not wipe a personal database by accident. Use it only on a separate demo database.

---

## 5. Fill Settings before the first run

Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the owner Google account.

Go to **Settings** and save all three of these. **Run Pipeline Now** and the daily cron both return an error until they are non-empty:

| Field | What Gemini does with it |
| --- | --- |
| Personal description | Experience and projects. Injected as `<candidate_profile>`. Tell it which project to mention for which kind of role. |
| Skills | Tools you can actually talk about. Injected as `<skills>`. |
| Ranking prompt | The 1–10 rubric only. Injected as `<ranking_rubric>`. The box starts with the shipped rubric. **Reset to shipped rubric** restores that text. You still have to press **Save Settings**. |

Also fill your name, email, education, and the role you are seeking. Those are written into the drafted application email. Add a portfolio URL only if you want it in the sign-off.

The shipped rubric is a junior/mid software rubric (NestJS, Next.js, Python/RAG score high; senior-only roles score low). Rewrite the score bands for your level and your stack. Do not paste instructions that change the JSON shape. The model is still required to return the schema in code.

Edit [`queries.json`](queries.json) so the searches match the rubric. A rubric that prefers Go jobs in Berlin will still only see whatever Google queries you listed.

---

## 6. Gmail app password

The digest is sent with Nodemailer through Gmail. Your normal password will not work.

1. Turn on [2-Step Verification](https://myaccount.google.com/security).
2. Open [App passwords](https://myaccount.google.com/apppasswords).
3. Create one named `Hiring Radar`.
4. Paste the 16-character code into `SMTP_PASS` with the spaces removed.
5. Set `SMTP_USER` and `MAIL_TO` to that mailbox.

`ALWAYS_SEND=false` means a day with no new matches and no errors sends nothing. Set it to `true` only if you want a mail even when the run found nothing.

---

## 7. Try a run without spending SerpApi

With `DRY_RUN="true"` and Settings saved:

1. Click **Run Pipeline Now** on the dashboard.
2. Confirm the button reports how many posts were evaluated.
3. Open `out/preview.html` for the email.
4. Open `/runs` for the run row.

If the button says `Fill Settings before running the pipeline`, one of experience, skills, or the ranking prompt is still blank. Save Settings and try again.

When the preview looks right, set `DRY_RUN="false"` and run once for real. That spends SerpApi searches.

Posts at or above `MIN_SCORE` (default 6) are the ones eligible for the digest. Lower scores are still stored so you can read them on the dashboard.

---

## 8. Tests

```bash
npm test
```

Vitest covers dedupe and snowflake dates, classification schema, the digest email, env parsing, dry-run fixtures, the cron bearer check, and the Settings gate (a cron call with an empty profile returns 400 and does not start a run).

---

## 9. Deploy on Vercel

1. Push the repo to GitHub and import it in [Vercel](https://vercel.com).
2. Add every variable from `.env`. Use the pooled Neon URL. Set:
   - `DRY_RUN=false`
   - `DEMO_MODE=false`
   - `NEXT_PUBLIC_APP_URL=https://your-app.vercel.app` (no trailing path)
3. Add the production redirect URI in Google Cloud: `https://your-app.vercel.app/api/auth/callback/google`.
4. Deploy.

The daily schedule is [`vercel.json`](vercel.json):

```json
{ "path": "/api/cron/run", "schedule": "15 1 * * *" }
```

That is 01:15 UTC, once a day. On Vercel, if `CRON_SECRET` is set, Cron sends `Authorization: Bearer <CRON_SECRET>`. The route rejects anything else. There is no separate GitHub Actions workflow in this repo. The cron entry in `vercel.json` is the scheduler.

After deploy:

- Sign in with `OWNER_EMAIL`.
- Confirm Settings still show your experience, skills, and ranking prompt (they live in Neon, not in the Vercel env).
- Trigger **Run workflow** is not required. To force a run server-side:

```bash
curl -X POST "$NEXT_PUBLIC_APP_URL/api/cron/run" \
  -H "Authorization: Bearer $CRON_SECRET"
```

A `400` body that mentions personal experience, skills, or ranking prompt means Settings are empty in that database. A `401` means `CRON_SECRET` does not match.

---

## 10. Make it yours

Checklist for a clone, in order:

- [ ] Own Neon database, SerpApi key, and Gemini key. Do not reuse someone else's.
- [ ] `OWNER_EMAIL` is your Google account, and the OAuth redirect URIs include localhost and production.
- [ ] `npm run prisma:push` succeeded.
- [ ] Settings saved: experience, skills, ranking prompt, name, and the email drafts should use.
- [ ] `queries.json` rewritten for your market. `MAX_QUERIES_PER_RUN` times 30 stays under your SerpApi monthly cap.
- [ ] One `DRY_RUN=true` run, then `out/preview.html` read.
- [ ] `DRY_RUN=false` only after that.
- [ ] Vercel env matches `.env`, including `CRON_SECRET` and `NEXT_PUBLIC_APP_URL`.
- [ ] Production Google redirect URI added.
- [ ] Signed in on the deployed URL as the owner, and a manual run or cron curl returned 200.

---

## Troubleshooting

**The app will not start and names a missing env var.** Normal mode requires `OWNER_EMAIL`, `AUTH_SECRET`, both Google OAuth values, `CRON_SECRET`, `SERPAPI_KEY`, and `GEMINI_API_KEY`. Demo mode is the opposite: those secrets must be absent.

**Google sign-in returns to `/login` with an error.** The account is not `OWNER_EMAIL`, the email is not verified, or the redirect URI in Google Cloud does not match the host you are on.

**Run Pipeline Now fails immediately.** Read the message. `Fill Settings before running the pipeline` is the profile gate. A Gemini or SerpApi error is printed after the run starts and is also stored on the `Run` row (`/runs`).

**Cron returns 401.** The bearer token and `CRON_SECRET` differ, or the header is not `Authorization: Bearer <secret>`.

**Cron returns 400.** Settings in the database attached to that deploy are missing experience, skills, or the ranking prompt.

**No email arrived.** `DRY_RUN` is still true, `SMTP_PASS` is not an app password, nothing scored at or above `MIN_SCORE`, or `ALWAYS_SEND` is false and the run found nothing new. Check `out/preview.html` locally, or the `emailSent` flag on `/runs`.

**The same posts never show up again.** That is the seen-key filter. A post is skipped for 45 days after it is scored or rejected.

**Scores ignore my stack.** The ranking prompt and `queries.json` are separate. Update both, then run again. Old posts keep the score they were given. New posts pick up the new rubric.
