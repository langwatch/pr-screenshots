"""Replays ch-memory-limit-exceeded's refId A, read from an alerts.json, on a local fixture.

Grafana-like: an instant query once a minute, last(A) > threshold for the rule's `for`, empty A is
No Data (mapped to OK). For each phase it also reads A every 5s over the phase's steady part
(15m after its start to its end) and prints the lowest value: a dip under the threshold there
resets the pending timer. usage: evaluate2.py <alerts.json> <port> <t0> <label>
"""
import json, sys, urllib.parse, urllib.request
alerts, port, t0, label = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
def q(expr, ts):
    url = f"http://127.0.0.1:{port}/api/v1/query?" + urllib.parse.urlencode({"query": expr, "time": ts})
    r = json.load(urllib.request.urlopen(url))
    if r["status"] != "success":
        raise SystemExit(f"query failed: {r}")
    return [float(s["value"][1]) for s in r["data"]["result"]]
rule = next(r for r in json.load(open(alerts)) if r["uid"] == "ch-memory-limit-exceeded")
data = {d["refId"]: d["model"] for d in rule["data"]}
expr, threshold = data["A"]["expr"], data["C"]["conditions"][0]["evaluator"]["params"][0]
pending = int(rule["for"].rstrip("m"))
PHASES = [("P1 dashboard only: 240 LWQL", 5, 35),
          ("P2 mix: 240 LWQL + 150 other", 45, 75),
          ("P3 150 other, no app refusal series", 85, 115),
          ("P4 50 other (under threshold)", 125, 155),
          ("P5 150 other + 60 LWQL on a private dataplane", 165, 195),
          ("P6 150 other + LWQL bursts of 60 every 4m", 205, 235),
          ("P7 150 other, parts > 300 (guard)", 245, 275)]
print(f"== {label}: {alerts} (fixture on :{port})\nA = {expr}\ncondition: last(A) > {threshold}, for {rule['for']}, evaluated every 1m")
since, states = None, {}
for m in range(0, 285):
    v = q(expr, t0 + m * 60)
    breach = bool(v) and v[0] > threshold
    since = (since if since is not None else m) if breach else None
    states[m] = (v[0] if v else None, since is not None and m - since >= pending)
for name, a, b in PHASES:
    peak = max((states[m][0] or 0) for m in range(a, b + 1))
    fired = any(states[m][1] for m in range(a, b + 1))
    fine = [q(expr, t0 + a * 60 + 900 + s) for s in range(0, (b - a) * 60 - 900 + 1, 5)]
    low = min((v[0] if v else 0.0) for v in fine)
    print(f"  {name:<48} A peak {peak:6.1f}  5s-min {low:6.1f}  -> {'FIRES' if fired else 'silent'}")
