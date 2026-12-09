// Stand-in for the jev classifier HTTP API (POST /v1/systemone) that answers 503 every
// time, so every page of a run fails and the run must finish FAILED. No model, no key.
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
const dir = new URL(".", import.meta.url).pathname;
const log = (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o }));
createServer({ key: readFileSync(`${dir}key.pem`), cert: readFileSync(`${dir}cert.pem`) }, async (req, res) => {
  for await (const _ of req);
  if (req.method !== "POST" || req.url !== "/v1/systemone") { res.writeHead(404).end("{}"); return; }
  log({ event: "forced", status: 503 });
  res.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: "forced_unavailable" }));
}).listen(28445, "127.0.0.1", () => log({ event: "listening", url: "https://127.0.0.1:28445/v1/systemone", mode: "5xx-every-time" }));
