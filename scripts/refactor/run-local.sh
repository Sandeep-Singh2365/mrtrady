#!/bin/sh
# Starts the built API (port 4000, embedded PostgREST) and web (port 3000) against the local mt_run database.
# Usage (repo root, after npm run build):  sh scripts/refactor/run-local.sh
for p in $(pgrep -f "dist/main.js"); do kill $p; done 2>/dev/null; pkill -f "next start" 2>/dev/null; pkill -f "next-server" 2>/dev/null; pkill -f postgrest 2>/dev/null
for port in 3000 3001 4000; do fuser -k -n tcp $port >/dev/null 2>&1; done; sleep 2
export DATABASE_URL=postgresql://mt_owner:mt@127.0.0.1:5432/mt_run AUTHENTICATOR_PASSWORD=local JWT_SECRET=local-capture-secret-local-capture-1
export POSTGREST_EMBEDDED=true POSTGREST_BIN=${POSTGREST_BIN:-/home/claude/tools/postgrest/postgrest} API_PORT=4000 FILE_STORAGE_DRIVER=local
export SCHEDULER_ENABLED=false TICK_ON_REQUEST=false PUBLIC_APP_URL=http://localhost:3000 AUTH_AUTOCONFIRM=true
node db/migrate.mjs >/dev/null && (node apps/api/dist/main.js > /tmp/api-local.log 2>&1 &)
(cd apps/web && API_ORIGIN=http://127.0.0.1:4000 npx next start -p 3000 > /tmp/web-local.log 2>&1 &)
for i in $(seq 1 60); do curl -sf http://localhost:3000/api/health >/dev/null && curl -sf -o /dev/null http://localhost:3000/auth && echo "up" && exit 0; sleep 1; done
echo "did not start"; tail -20 /tmp/api-local.log; exit 1
