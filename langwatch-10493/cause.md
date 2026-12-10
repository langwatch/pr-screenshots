# cause.md: per-organisation ClickHouse reads hang about 2.5 minutes and starve the shared store

## Where it first goes wrong (origin/main cf669cff48)
1. `packages/clickhouse-client/src/client.ts:338-343`: a read's attempt runs under `RetryPolicy`,
   and `resilience.ts:70` classes the vendor client's socket timeout ("Timeout error.", the
   30 s `request_timeout` default, never set: `process-stores/src/clickhouse-member.ts:99`) as
   transient, so a connection that never answers is retried in place up to 5 times
   (`retry.ts:45`): 5 x 30 s + backoff = 150-158 s. Prod saw 118-170 s.
2. `client.ts:356-363`: the statement slot wraps those retries, so it is held the whole time.
3. `process-stores/src/clickhouse-member.ts:332` + `:362`: ONE `ClickHouseStatementAdmission`
   ("routed") fronts the shared endpoint and every private route, so hung private reads fill
   it and every other tenant waits 20 s and is shed: 503 `clickhouse_overloaded`.
4. `client.ts:80-83`: a socket timeout carries no `code`, so it is not mapped to
   `clickhouse_unavailable` and surfaces as a 500 "unknown error" ("Timeout error.").

Why the socket never answers is outside the app: a tunnel/NAT gateway that forgets a flow
without RST/FIN. The request never reaches their ClickHouse (local repro: 0 queries logged).
Our keep-alive TTL is the vendor default 2.5 s (`eagerly_destroy_stale_sockets` off), so a
gateway idle-drop alone needs an idle timeout under ~2.5 s, a URL `keep_alive_idle_socket_ttl`
override, or event-loop lag past the TTL (vendor issue #294); worth checking the route URL.

## Equivalent inputs (each a case in the failing test)
- "Timeout error." / "Timeout error" / `name: "TimeoutError"` (isDriverTimeout's regex + name)
- the private route reached by `tenantId`, by `organizationId`, by `tenantIds` (statementTarget)

## Sweep (shape: driver socket timeout retried in place under a slot; one bound for all endpoints)
| place | verdict | why |
|---|---|---|
| client.ts `statement()` (every read) | same bug | fixed |
| client.ts `command()` | same shape | timeout retried in place under the slot; fixed the same way |
| client.ts `sendInsert()` | safe | only ECONNREFUSED is retried in place |
| client.ts `stream()` | safe | no slot, no retry |
| clickhouse-member.ts admission | same bug | fixed: one bound per private target |
| connection.ts `clientFor` | safe | one vendor client (socket pool) per URL already |
| vendorClient.ts `VendorClientResilience` / managed-client.ts | same shape, dormant | no production caller (git grep) |
| LWQL executor / provisioning, ops-explain, store-targets admin | not this | own clients, no in-place retry, no shared bound |
| eventing replay `client.stream` | safe | stream path, no slot |

## Options
A. (smallest) Stop retrying a socket timeout in place (reads and commands) and map it to
   `clickhouse_unavailable`. Fail time 158 s -> 30 s, slot held 30 s not 158 s. Does not
   isolate: 8 hung private reads still shed the shared tenants for 30 s.
B. A + one statement bound per private target (`privateTargetLimiter`), built by the member
   from the same `ClickHouseStatementAdmission`; shared keeps the "routed" bound and metrics.
   Copies the repo's existing pattern: one vendor client per URL (connection.ts `clientFor`),
   lane caps in one admission (ADR-114, managed-client.ts `statementLaneCaps`).
C. B + a shorter `request_timeout` for private routes. Rejected: a legitimate long read
   would fail; the slot isolation already protects other tenants.
D. Per-target sub-cap inside the shared admission. Rejected: the private target still holds
   shared slots up to its cap, and the private server already has its own pool.

Chosen: B.

## Challenge (2 refuters, Claude subagents; judge NOT JUDGED: no other-vendor judge configured, WARIKE_JUDGE_CMD unset)
| lens | objection | answer |
|---|---|---|
| alternative + second-order | B leaves a reused dead socket to wait 30 s and then fail: "fail fast and retry" is not met; vendor `keep_alive` options unused | Changed: a private route opens a fresh connection per statement (`keep_alive.enabled: false`), so a socket the tunnel gateway forgot is never reused. Repro proves it (idle-drop proxy). Cost: one TCP handshake per statement on private routes only. |
| alternative + second-order | no-retry of the socket timeout applies to shared reads too | Kept, deliberately: on any endpoint, five 30 s waits hold a slot 150 s; the queue still retries the job (classifier reads the wrapped reason). |
| correctness + failure | `command()` still retries the timeout 5x and surfaces raw "Timeout error." | Changed: commands get the same no-retry rule and the `clickhouse_unavailable` mapping; test added. |
| correctness + failure | `tenantIds: []` + `organizationId` refused at slot lookup | Out of scope (kept to the ask: no caller sends it); noted. |
| alternative + second-order | each private bound copies the shared size | Out of scope: matches that endpoint's own socket pool size. |

Verdict: survives narrowed, with the two changes above folded into option B.
