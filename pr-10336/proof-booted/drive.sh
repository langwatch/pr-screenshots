#!/bin/bash
# Goal 1: create an Instant Eval run through the booted API, poll it to a terminal state.
# Goal 2: GET a known id (200) and an unknown id (404).
set -u
TOK="$(cat "$PROOF_TOKEN_FILE")"  # the seeded fixed local-dev private token, apps/tasks/src/storage-seed/storage-seed.ts:165
SHOW='sk-lw-LocalDevPrivate1_…'
B=http://127.0.0.1:7590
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
echo "### $(date -u +%FT%TZ) HEAD=$(git -C /home/ubuntu/worktrees/instant-evals-step1/.worktrees/proof-1344-booted rev-parse HEAD)"
echo "### Goal 1: create a run (target=trace, one yes/no question)"
BODY='{"name":"proof-1344 booted","target":"traces","start":"2026-12-04T00:00:00Z","questions":[{"instructions":"Is the assistant answer factually correct?"}]}'
OUT=$(req POST /api/v1/instant-evals "$BODY"); echo "$OUT"
RUN=$(echo "$OUT" | sed -n '/^{/p' | jq -r .id)
echo "### run id = $RUN"
echo "### Poll GET /api/v1/instant-evals/$RUN until terminal (status transitions only)"
last=""
for i in $(seq 1 90); do
  j=$(curl -sS "$B/api/v1/instant-evals/$RUN" -H "Authorization: Bearer $TOK" -H 'X-Project-Id: local-dev-project')
  s=$(echo "$j" | jq -c '{status, found: .rowsFound, judged: .rowsJudged, matched, error}' 2>/dev/null)
  if [ "$s" != "$last" ]; then echo "[$(date -u +%T)] $s"; last=$s; fi
  case "$(echo "$j" | jq -r .status)" in succeeded|SUCCEEDED|finished|FINISHED|failed|FAILED|cancelled|CANCELLED|completed|COMPLETED) break;; esac
  sleep 2
done
echo "### Goal 2a: GET known id"
req GET /api/v1/instant-evals/$RUN
echo "### Goal 2b: GET unknown id"
req GET /api/v1/instant-evals/instant_eval_doesnotexist0000000000
echo "### results of the run"
req GET "/api/v1/instant-evals/$RUN/results"
