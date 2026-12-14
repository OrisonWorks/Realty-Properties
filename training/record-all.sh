#!/usr/bin/env bash
# One-shot re-record: fresh training DB -> migrate + seed -> build + serve on :3200 -> record all videos.
# Everything points at the throwaway local Postgres (port 5433); the live database is never touched.
# usage (Git Bash, from training/):  bash record-all.sh [--no-build] [CODE ...]
set -euo pipefail
cd "$(dirname "$0")"
TRAINING="$PWD"; APP="$(cd .. && pwd)"

BUILD=1
if [[ "${1:-}" == "--no-build" ]]; then BUILD=0; shift; fi

L="postgresql://postgres:training@localhost:5433/realty_training"
export DATABASE_URL=$L DATABASE_URL_UNPOOLED=$L POSTGRES_PRISMA_URL=$L POSTGRES_URL_NON_POOLING=$L
export BLOB_READ_WRITE_TOKEN="" SMTP_HOST="" PAYMENT_PROVIDER=sandbox ALLOW_SANDBOX_PAYMENTS=true APP_URL=http://localhost:3200
# Throwaway secrets for the local copy only (a fresh clone has no .env.local to supply them).
export SESSION_SECRET="training-only-session-secret-$(date +%s)-0123456789abcdef"
export CRON_SECRET="training-only-cron-secret"

listeners() { netstat -ano | awk '$2 ~ /:(3200|5433)$/ && $4 == "LISTENING" {print $5}' | sort -u; }
if [[ -n "$(listeners)" ]]; then echo "Port 3200 or 5433 is already in use (an earlier run?). Stop it first." >&2; exit 1; fi

# On Windows, killing the bash job leaves next/postgres child processes running: kill each port's whole tree.
cleanup() {
  for p in $(listeners); do taskkill //PID "$p" //T //F > /dev/null 2>&1; done
  # Postgres forks detached children on Windows; stop any left from this folder's embedded-postgres.
  powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='postgres.exe'\" | Where-Object { \$_.CommandLine -like '*training/node_modules/@embedded-postgres*' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force }" > /dev/null 2>&1
  true
}
trap cleanup EXIT

rm -f .db.log  # else the READY check below can match the previous run's log
node db.mjs --fresh > .db.log 2>&1 &
until grep -q READY .db.log; do sleep 1; done

cd "$APP"
npx prisma migrate deploy > /dev/null
npx tsx prisma/seed.ts | tail -1
[[ $BUILD == 1 ]] && npm run build > "$TRAINING/build.log" 2>&1
npx next start -p 3200 > "$TRAINING/server.log" 2>&1 & SERVER=$!
until curl -s -o /dev/null http://localhost:3200/login; do sleep 1; done
echo "server up"

cd "$TRAINING"
rm -rf .recordings
TRAINING_SERVER_LOG="$(cygpath -w "$TRAINING/server.log" 2>/dev/null || echo "$TRAINING/server.log")" node record.mjs "$@"
