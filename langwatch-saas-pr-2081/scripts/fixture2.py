"""OpenMetrics fixture for the ClickHouse Memory Limit Exceeded rule (R13), after-proof.

ClickHouse: 3 replicas, ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED scraped every 30s (at :25/:55),
one increment per refused query (measured 1:1 on clickhouse-server 26.8). App: 2 pods push
lwql_queries_total every 15s. `labelled` writes target="shared"|"private" (the app after the
follow-up); `today` writes no target label (the app as it is). Rates are per 15 minutes, each
phase lasts 30 minutes:
  P1   5-35m  dashboard only: 240 LangWatchQL refusals on the shared cluster
  P2  45-75m  mix: 240 LangWatchQL + 150 other users
  P3  85-115m other users 150; the app pods restarted at 80m (no refusal series)
  P4 125-155m other users 50 (under the threshold)
  P5 165-195m other users 150 + 60 LangWatchQL refusals on a private dataplane's own ClickHouse
  P6 205-235m other users 150 + LangWatchQL bursts of 60 every 4m, landing 1s after a scrape
  P7 245-275m other users 150 while parts > 300 (the guard mutes)
usage: fixture2.py <t0> labelled|today
"""
import sys
T0, MODE = int(sys.argv[1]), sys.argv[2]
END = 285 * 60
def steady(start, per15):
    n = 2 * per15
    return [start * 60 + int(i * 1800 / n) for i in range(n)]
other = steady(45, 150) + steady(85, 150) + steady(125, 50) + steady(165, 150) + steady(205, 150) + steady(245, 150)
shared = steady(5, 240) + steady(45, 240) + [205 * 60 + 26 + 240 * k for k in range(8) for _ in range(60)]
private = steady(165, 60)
def count(events, t):
    return sum(1 for e in events if e <= t)
out = ["# TYPE ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED gauge"]
ch_events = sorted(other + shared)
for t in range(25, END + 1, 30):
    total = count(ch_events, t)
    for r in range(3):  # spread round-robin: replica r holds every third refusal
        out.append(f'ClickHouseErrorMetric_MEMORY_LIMIT_EXCEEDED{{instance="ch-{r}"}} {(total + 2 - r) // 3} {T0 + t}')
out.append("# TYPE lwql_queries_total gauge")
for t in range(0, END + 1, 15):
    if 80 * 60 < t < 160 * 60:
        continue  # pods restarted at 80m; no refusal until 165m, so no series
    for target, events in (("shared", shared), ("private", private)):
        if target == "private" and t < 165 * 60:
            continue
        n = count(events, t)
        for p, inst in enumerate(("app-a", "app-b")):
            label = f',target="{target}"' if MODE == "labelled" else ""
            out.append(f'lwql_queries_total{{instance="{inst}",caller="dashboard",outcome="query_memory_exceeded"{label}}} {(n + 1 - p) // 2} {T0 + t}')
out.append("# TYPE ClickHouseAsyncMetrics_CGroupMemoryUsed gauge")
out += [f'ClickHouseAsyncMetrics_CGroupMemoryUsed{{instance="ch-{r}"}} {int(7.7 * 2**30)} {T0 + t}' for t in range(25, END + 1, 30) for r in range(3)]
out.append("# TYPE ClickHouseAsyncMetrics_CGroupMemoryTotal gauge")
out += [f'ClickHouseAsyncMetrics_CGroupMemoryTotal{{instance="ch-{r}"}} {24 * 2**30} {T0 + t}' for t in range(25, END + 1, 30) for r in range(3)]
out.append("# TYPE ClickHouseAsyncMetrics_MaxPartCountForPartition gauge")
out += [f'ClickHouseAsyncMetrics_MaxPartCountForPartition{{instance="ch-{r}"}} {500 if 240 * 60 <= t < 280 * 60 else 10} {T0 + t}' for t in range(25, END + 1, 30) for r in range(3)]
out.append("# EOF")
print("\n".join(out))
