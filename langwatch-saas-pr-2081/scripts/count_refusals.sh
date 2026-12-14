#!/usr/bin/env bash
# Run N memory-heavy queries as the capped user (max_memory_usage 100 MB, max_threads 4) and
# compare refused queries with the server's ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED delta.
N=${1:-20}; Q=${2:-"SELECT number % 20000000 AS k, groupArray(number) FROM numbers_mt(100000000) GROUP BY k FORMAT Null"}
metric() { curl -s 127.0.0.1:19363/metrics | awk '$1=="ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED"{print $2}'; }
before=$(metric); refused=0
for i in $(seq 1 "$N"); do
  out=$(curl -s -u dash: "127.0.0.1:18124/" --data-binary "$Q")
  grep -q "MEMORY_LIMIT_EXCEEDED" <<<"$out" && refused=$((refused+1))
done
after=$(metric)
echo "query: $Q"
echo "queries run: $N  refused (code 241, as the client sees it): $refused"
echo "ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED: before=$before after=$after delta=$((after-before))"
curl -s -u default: 127.0.0.1:18124/ --data-binary "SELECT name, value, remote FROM system.errors WHERE name='MEMORY_LIMIT_EXCEEDED' FORMAT TSV"
