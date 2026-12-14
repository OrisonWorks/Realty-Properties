# Tutorial videos

Scripted screen recordings of every page of the portal, made with Playwright against a
**throwaway local copy** of the system. They never touch the live site or its database.

| Folder / file | What it is |
| --- | --- |
| `db.mjs` | Runs a private Postgres on port 5433 (data in `.pg/`, UTF-8) |
| `record.mjs` | Records the videos into `videos/` (MP4, H.264, 1280×720) plus `videos/index.json` |
| `lib.mjs` | Captions, pointer, highlight ring, title cards, MP4 conversion |
| `tutorials-*.mjs` | One script per video: what to click and what each caption says |

## Re-record after the screens change

Needs Node 20+, Microsoft Edge and ffmpeg on PATH. Run from `realty-pms/`.

```powershell
cd training; npm install; npx playwright-core install ffmpeg

# 1. Training database (leave running)
node db.mjs --fresh

# 2. In a second window: create tables and demo data in the TRAINING database
cd ..
$local = "postgresql://postgres:training@localhost:5433/realty_training"
$env:DATABASE_URL = $local; $env:DATABASE_URL_UNPOOLED = $local
$env:POSTGRES_PRISMA_URL = $local; $env:POSTGRES_URL_NON_POOLING = $local
npx prisma migrate deploy; npx tsx prisma/seed.ts

# 3. Same window: build and serve the app on it (email off, sandbox payments)
$env:BLOB_READ_WRITE_TOKEN = ""; $env:SMTP_HOST = ""; $env:PAYMENT_PROVIDER = "sandbox"
$env:APP_URL = "http://localhost:3200"
npm run build; npx next start -p 3200 *> training\server.log

# 4. Third window: record (all videos, or name some: node record.mjs T04 M08)
cd training; $env:TRAINING_SERVER_LOG = "$PWD\server.log"; node record.mjs
```

Or do steps 1–4 in one go from Git Bash (fresh database, throwaway secrets, cleans up after):
`cd training; bash record-all.sh` (add `--no-build` to reuse the last build, or video codes to record only some).

## Publish to the portal

The **Help & Tutorials** page (`/tenant/help`, `/manager/help`) plays the videos from
`public/tutorials/` and lists them from `src/lib/tutorials.json`. After recording:

```powershell
Copy-Item training\videos\*.mp4 public\tutorials\; Copy-Item training\videos\index.json src\lib\tutorials.json
```

then commit and push; Vercel deploys them with the app. Each role sees only its own videos
(admins see all). The files are public static URLs, so keep them to demonstration data.

Notes:

- Always start from `db.mjs --fresh` and a new seed when recording everything: the videos run
  in order and later ones use what earlier ones created (M04 lets the shop added in M03, M10
  answers the query raised in T06, M08 confirms the transfer reported in T05).
- C02 reads the password-reset link from the server log, because email is off in the
  training copy. That is why `TRAINING_SERVER_LOG` is needed.
- `.env.local` points at the **live** database. Steps 2–3 override it for that window only;
  never run the seed in a window without those overrides.
- A failing video leaves a screenshot in `.recordings/<CODE>-error.png`.
