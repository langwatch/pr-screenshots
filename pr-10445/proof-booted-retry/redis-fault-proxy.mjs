// RESP-aware TCP proxy between the WORKER and Redis (the API talks to Redis directly).
// recordFinished persists by staging a group-queue job: EVALSHA/EVAL of the stage script
// (9 keys) whose args carry the group "<tenant>/command/recordFinished/...".
// Mode file ./mode: "reject-first" -> the FIRST such stage is swapped for an unknown
// command, so Redis itself answers an -ERR in the same reply slot (pipelining stays in
// order) and the Lua never runs; every later one passes. "pass" -> everything passes.
// Every recordFinished stage is logged (rejected or passed) with a timestamp.
import { readFileSync } from "node:fs";
import net from "node:net";

const [, , listenPort, upstreamPort] = process.argv;
const dir = new URL(".", import.meta.url).pathname;
const mode = readFileSync(`${dir}mode`, "utf8").trim();
const log = (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o }));
let rejected = 0;
let passed = 0;

const encode = (args) =>
  Buffer.concat([
    Buffer.from(`*${args.length}\r\n`),
    ...args.flatMap((a) => [Buffer.from(`$${a.length}\r\n`), a, Buffer.from("\r\n")]),
  ]);

// Returns { args, end } for one complete RESP array at buf[0..], or null if incomplete.
function parseOne(buf) {
  if (buf.length === 0) return null;
  if (buf[0] !== 0x2a) {
    const nl = buf.indexOf("\r\n");
    return nl < 0 ? null : { args: null, end: nl + 2 }; // inline command: pass as-is
  }
  let nl = buf.indexOf("\r\n");
  if (nl < 0) return null;
  const n = Number(buf.subarray(1, nl).toString());
  let pos = nl + 2;
  const args = [];
  for (let i = 0; i < n; i++) {
    nl = buf.indexOf("\r\n", pos);
    if (nl < 0) return null;
    const len = Number(buf.subarray(pos + 1, nl).toString());
    const start = nl + 2;
    if (buf.length < start + len + 2) return null;
    args.push(buf.subarray(start, start + len));
    pos = start + len + 2;
  }
  return { args, end: pos };
}

function rewrite(args) {
  const name = args[0].toString().toUpperCase();
  if (name !== "EVALSHA" && name !== "EVAL") return null;
  const strs = args.map((a) => a.toString());
  const numKeys = strs[2];
  // STAGE_LUA: EVALSHA sha 9 k1..k9 stagedJobId groupId dispatchAfterMs dedupId dedupTtlMs jobDataJson ...
  if (numKeys === "9") log({ event: "stage-seen", groupId: strs[13] });
  const group = numKeys === "9" ? strs[13] : strs.find((s) => s.includes("/command/recordFinished/"));
  if (!group || !group.includes("/command/recordFinished/")) return null;
  const jobData = numKeys === "9" ? strs[17] : "";
  const runId = /"runId":"([^"]+)"/.exec(jobData)?.[1] ?? null;
  const outcome = /"outcome":"([^"]+)"/.exec(jobData)?.[1] ?? null;
  const base = { write: "recordFinished stage", cmd: name, numKeys, groupId: group, runId, outcome };
  if (numKeys !== "9") {
    log({ event: "other-recordFinished-script", ...base });
    return null;
  }
  if (mode === "reject-first" && rejected === 0) {
    rejected++;
    log({ event: "REJECTED", rejectedSoFar: rejected, passedSoFar: passed, ...base, reply: "-ERR unknown command 'P1362R_INJECTED_FAULT' (from Redis)" });
    return [Buffer.from("P1362R_INJECTED_FAULT")];
  }
  passed++;
  log({ event: "PASSED", rejectedSoFar: rejected, passedSoFar: passed, ...base });
  return null;
}

net
  .createServer((client) => {
    const upstream = net.connect(Number(upstreamPort), "127.0.0.1");
    let pending = Buffer.alloc(0);
    client.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      const out = [];
      for (;;) {
        const one = parseOne(pending);
        if (!one) break;
        const raw = pending.subarray(0, one.end);
        const swapped = one.args ? rewrite(one.args) : null;
        out.push(swapped ? encode(swapped) : raw);
        pending = pending.subarray(one.end);
      }
      if (out.length) upstream.write(Buffer.concat(out));
    });
    upstream.on("data", (d) => client.write(d));
    const close = () => { client.destroy(); upstream.destroy(); };
    client.on("error", close); upstream.on("error", close);
    client.on("close", close); upstream.on("close", close);
  })
  .listen(Number(listenPort), "127.0.0.1", () => log({ event: "listening", mode, listen: `127.0.0.1:${listenPort}`, upstream: `127.0.0.1:${upstreamPort}` }));
