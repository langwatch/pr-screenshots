// Stand-in for the jev classifier HTTP API (POST /v1/systemone). Mode is read per request from ./mode:
//   ok   -> asks a REAL model (Gemini) each question (key read from 1Password in-process; never argv/env/file)
//   5xx  -> answers 503 every time
//   403  -> answers 403 every time (a permanent refusal)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
const dir = new URL(".", import.meta.url).pathname;
const opToken = readFileSync(`${process.env.HOME}/.secrets/op-service-account.token`, "utf8").trim();
const GEMINI_KEY = execFileSync("op", ["read", "op://My LangWatch Agents/GEMINI_API_KEY/credential"], {
  env: { PATH: process.env.PATH, HOME: process.env.HOME, OP_SERVICE_ACCOUNT_TOKEN: opToken },
  encoding: "utf8",
}).trim();
const MODEL = "gemini-flash-latest";
const log = (o) => console.log(JSON.stringify({ t: new Date().toISOString(), ...o }));
const mode = () => { try { return readFileSync(`${dir}mode`, "utf8").trim(); } catch { return "ok"; } };
async function ask({ state, q }) {
  const prompt = `You are a strict evaluator. Read the TEXT and answer the QUESTION.\nQUESTION: ${q.instructions}\n` +
    (q.criteria ? `CRITERIA: ${JSON.stringify(q.criteria)}\n` : "") +
    `Reply with JSON only: {"probability": <number 0..1 that the answer is true>}\nTEXT:\n${state}`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`gemini ${res.status} ${body?.error?.status ?? ""}`);
  const raw = body.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  const p = Math.min(1, Math.max(0, Number(JSON.parse(raw).probability)));
  return { p, raw, usage: body.usageMetadata ?? {} };
}
createServer({ key: readFileSync(`${dir}key.pem`), cert: readFileSync(`${dir}cert.pem`) }, async (req, res) => {
  let data = ""; for await (const c of req) data += c;
  if (req.method !== "POST" || req.url !== "/v1/systemone") { res.writeHead(404).end("{}"); return; }
  const m = mode();
  if (m === "5xx") { log({ event: "forced", mode: m, status: 503 }); res.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: "forced_unavailable" })); return; }
  if (m === "403") { log({ event: "forced", mode: m, status: 403 }); res.writeHead(403, { "content-type": "application/json" }).end(JSON.stringify({ error: "forced_forbidden" })); return; }
  try {
    const { state, questions } = JSON.parse(data);
    const answers = {}; let inTok = 0, outTok = 0;
    for (const [id, q] of Object.entries(questions)) {
      const { p, raw, usage } = await ask({ state, q });
      inTok += usage.promptTokenCount ?? 0; outTok += usage.candidatesTokenCount ?? 0;
      answers[id] = q.type === "noul" ? { type: "noul", noul: p } : { type: q.type, noul: p };
      log({ event: "judged", model: MODEL, questionId: id, type: q.type, textChars: state.length, textHead: state.slice(0, 80), geminiRaw: raw, probability: p });
    }
    const out = { model: `fake-jev->${MODEL}`, answers, usage: { input_tokens: inTok, output_tokens: outTok } };
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
  } catch (e) {
    log({ event: "error", error: String(e.message) });
    res.writeHead(502, { "content-type": "application/json" }).end(JSON.stringify({ error: "upstream" }));
  }
}).listen(28444, "127.0.0.1", () => log({ event: "listening", url: "https://127.0.0.1:28444/v1/systemone", model: MODEL }));
