#!/bin/bash
# Ingest 4 small LLM traces over the public OTLP endpoint with the seeded ingestion key.
set -u
KEY="${LANGWATCH_API_KEY:?set LANGWATCH_API_KEY}"
now=$(date +%s%N)
i=0
while IFS='|' read -r q a; do
  i=$((i+1))
  tid=$(openssl rand -hex 16); sid=$(openssl rand -hex 8)
  st=$((now + i*1000000)); en=$((st + 500000000))
  body=$(jq -nc --arg tid "$tid" --arg sid "$sid" --arg st "$st" --arg en "$en" --arg q "$q" --arg a "$a" '{resourceSpans:[{resource:{attributes:[{key:"service.name",value:{stringValue:"proof1362r-booted"}}]},scopeSpans:[{scope:{name:"proof"},spans:[{traceId:$tid,spanId:$sid,name:"chat",kind:1,startTimeUnixNano:$st,endTimeUnixNano:$en,attributes:[{key:"langwatch.span.type",value:{stringValue:"llm"}},{key:"langwatch.input",value:{stringValue:$q}},{key:"langwatch.output",value:{stringValue:$a}},{key:"gen_ai.request.model",value:{stringValue:"gpt-proof"}}]}]}]}]}')
  echo "\$ curl -sS -i -X POST http://127.0.0.1:7596/api/otel/v1/traces -H 'Authorization: Bearer sk-lw-local-…' -H 'Content-Type: application/json' -d '<OTLP trace $tid: input=\"$q\" output=\"$a\">'"
  curl -sS -i -X POST http://127.0.0.1:7596/api/otel/v1/traces -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d "$body" | tr -d '\r' | grep -vi '^date:\|^set-cookie'
  echo
done <<'T'
What is the capital of France?|The capital of France is Paris.
What is 12 times 12?|12 times 12 is 150.
Translate "thank you" to Spanish.|"Thank you" in Spanish is "gracias".
Who wrote Romeo and Juliet?|Romeo and Juliet was written by Charles Dickens.
T
