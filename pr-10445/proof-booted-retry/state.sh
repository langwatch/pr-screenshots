#!/bin/bash
# Store state for one run: ClickHouse event_log + instant_eval_runs projection, Postgres outbox rows.
# Usage: state.sh <runId>
set -u
R=$1
CH="${CH_URL:?set CH_URL}"
ch() { echo "\$ clickhouse (127.0.0.1:28125/langwatch, own container p1362r-ch): $1"; curl -sS "$CH?database=langwatch" --data-binary "$1"; echo; }
ch "SELECT fromUnixTimestamp64Milli(toInt64(EventTimestamp)) AS at, EventType, substring(EventPayload,1,260) AS payload FROM event_log WHERE TenantId='local-dev-project' AND AggregateId='$R' ORDER BY EventTimestamp FORMAT TSVWithNames"
ch "SELECT EventType, count() AS n FROM event_log WHERE TenantId='local-dev-project' AND AggregateId='$R' AND EventType='lw.obs.instant_eval.finished' GROUP BY EventType FORMAT TSVWithNames"
ch "SELECT RunId, Status, Total, Progress, Failed, Skipped, Error, FinishedAt FROM instant_eval_runs FINAL WHERE TenantId='local-dev-project' AND RunId='$R' FORMAT TSVWithNames"
Q="select \"intentType\", status, attempts, \"createdAt\", \"dispatchedAt\", \"messageKey\" from langwatch_db.\"ProcessManagerOutbox\" where \"processKey\"='$R' order by \"createdAt\""
echo "\$ psql (127.0.0.1:25434/proofdb, own container p1362r-pg): $Q"
printf '%s;\n' "$Q" | sg docker -c "docker exec -i p1362r-pg psql -U proof -d proofdb"
