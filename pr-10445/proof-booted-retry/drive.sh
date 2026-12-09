#!/bin/bash
# Create one Instant Eval run through the booted API and poll GET /api/v1/instant-evals/<id> to a terminal state.
# Usage: drive.sh <label>   (the fake jev's mode is set beforehand, and shown in the log)
set -u
LABEL=$1
TOK="$(cat "$PROOF_TOKEN_FILE")"  # the seeded fixed local-dev private token, apps/tasks/src/storage-seed/storage-seed.ts:163-164
SHOW='sk-lw-LocalDevPrivate1_…'
B=http://127.0.0.1:7596
req() { # method path [body]
  local m=$1 p=$2 d=${3:-}
  if [ -n "$d" ]; then
    echo "\$ curl -sS -i -X $m $B$p -H 'Authorization: Bearer $SHOW' -H 'X-Project-Id: local-dev-project' -H 'Content-Type: application/json' -d '$d'"
    curl -sS -i -X "$m" "$B$p" -H "Authorization: Bearer $TOK" -H 'X-Project-Id: local-dev-project' -H 'Content-Type: application/json' -d "$d"
  else
    echo "\$ curl -sS -i -X $m $B$p -H 'Authorization: Bearer $SHOW' -H 'X-Project-Id: local-dev-project'"
    curl -sS -i -X "$m" "$B$p" -H "Authorization: Bearer $TOK" -H 'X-Project-Id: local-dev-project'
  fi | tr -d '\r' | grep -viE '^(date|set-cookie|traceparent|cross-origin|referrer-policy|x-content-type|x-frame|connection|keep-alive):'
  echo
}
echo "### $(date -u +%FT%TZ) [$LABEL] HEAD=$(git -C $HOME/worktrees/instant-evals-step1/.worktrees/proof-1362-retry rev-parse HEAD) fake-jev=5xx-every-time redis-proxy mode=$(cat "$(dirname "$0")/proxy/mode")"
echo "### create a run (target=traces, one yes/no question)"
BODY="{\"name\":\"proof-1362r $LABEL\",\"target\":\"traces\",\"start\":\"$(date -u -d '-1 day' +%FT00:00:00Z)\",\"questions\":[{\"instructions\":\"Is the assistant answer factually correct?\"}]}"
OUT=$(req POST /api/v1/instant-evals "$BODY"); echo "$OUT"
RUN=$(echo "$OUT" | sed -n '/^{/p' | jq -r .id)
echo "### run id = $RUN"
echo "### poll GET /api/v1/instant-evals/$RUN until terminal (status transitions only)"
last=""
for i in $(seq 1 150); do
  j=$(curl -sS "$B/api/v1/instant-evals/$RUN" -H "Authorization: Bearer $TOK" -H 'X-Project-Id: local-dev-project')
  s=$(echo "$j" | jq -c '{status, total, progress, matched, failed, skipped, error}' 2>/dev/null)
  if [ "$s" != "$last" ]; then echo "[$(date -u +%T)] $s"; last=$s; fi
  case "$(echo "$j" | jq -r .status)" in finished|failed|cancelled) break;; esac
  sleep 2
done
echo "### final GET"
req GET /api/v1/instant-evals/$RUN
echo "### results"
req GET "/api/v1/instant-evals/$RUN/results"
echo "RUN_ID=$RUN"
