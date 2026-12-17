#!/usr/bin/env bash
# Runs the vault rule tests against a throwaway local Postgres (16+).
# Usage: scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DATA="$(mktemp -d)"
PORT="${PORT:-54329}"
RUN_AS=""
if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$DATA"
  RUN_AS="runuser -u postgres --"
fi
cleanup() { $RUN_AS "$PG_BIN/pg_ctl" -D "$DATA" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

$RUN_AS "$PG_BIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
$RUN_AS "$PG_BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=''" -w start >/dev/null

PSQL=(psql -h "$DATA" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -t -f supabase/tests/vault_rules_test.sql | grep -v "^\s*$" | grep -v "^ [0-9a-f-]\{36\}$"
