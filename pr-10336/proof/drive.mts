// Use-proof driver for langwatch/tasks#1344. Real: ClickHouse (private container, migration 00098),
// ClickHouseInstantEvalRunRepository, InstantEvalRunContextService, InstantEvalPlanService,
// the plan/judge-page intent handlers, OutboxDispatcherService (+InMemoryProcessStore), the REST
// router over the real REST runtime, InstantEvalReadsService. Stubbed: LWQL row source (no analytics
// stack), peer project identity, the judge-page body after context.load, the pipeline's command sink.
import { randomUUID } from "node:crypto";

import { createClient } from "@clickhouse/client";
import {
  bindMiddlewareContext,
  canonicalErrorResponse,
  createRestRuntime,
} from "@langwatch/api/rest";
import { InMemoryProcessStore, isOutboxRetryRefused, OutboxDispatcherService } from "@langwatch/eventing";
import { instantEvalRestCredential, type InstantEvalApi } from "@langwatch/instant-eval-contract";
import { createApiFixture } from "@langwatch/test-harness/api-fixture";
import { restTestAuthorization } from "@langwatch/test-harness/trpc-members";

const W = "/home/ubuntu/worktrees/instant-evals-step1/.worktrees/tasks1344-run-not-visible-retry";
const SRC = `${W}/modules/instant-eval/process/src`;
const { ClickHouseInstantEvalRunRepository } = await import(
  `${SRC}/repositories/clickhouse/clickhouse.instant-eval-run.repository.ts`
);
const { InstantEvalRunContextService } = await import(`${SRC}/services/instant-eval-run-context.service.ts`);
const { InstantEvalPlanService } = await import(`${SRC}/services/instant-eval-plan.service.ts`);
const { InstantEvalReadsService } = await import(`${SRC}/services/instant-eval-reads.service.ts`);
const { toInstantEvalRunWire } = await import(`${SRC}/rules/instant-eval-wire.rules.ts`);
const intents = await import(`${SRC}/eventing/instant-eval-processing.intent.ts`);
const data = await import(`${SRC}/eventing/instant-eval-processing-data.process.ts`);
const { instantEvalRest } = await import(`${SRC}/transport/instant-eval.rest.ts`);
const { buildIntentHandlers } = await import(`${W}/packages/eventing/src/process-manager/processRuntime.ts`);

const say = (...a: unknown[]) => console.log(...a);
const ch = createClient({
  url: "http://127.0.0.1:18123/proof1344",
  clickhouse_settings: { date_time_input_format: "best_effort" },
});
const runs = ClickHouseInstantEvalRunRepository.create({ resolveClient: async () => ch });
const PROJECT = `proof1344-${randomUUID().slice(0, 8)}`;

function contextService({ identity = true }: { identity?: boolean } = {}) {
  return InstantEvalRunContextService.create({
    runs,
    peers: {
      findProjectCaller: async ({ projectId }: { projectId: string }) => ({ id: projectId, lwqlKey: "lwql-proof" }),
      resolveProjectProtections: async () => ({}),
      isQueryIdentityAvailable: () => identity,
    },
  });
}

function planService(context: unknown) {
  return InstantEvalPlanService.create({
    context,
    rowSource: {
      probe: async () => [{ name: "TraceId", type: "String" }],
      count: async () => 0,
      sampleKeys: async () => [],
    },
    textSource: { readTexts: async () => [] },
    keyCaps: { langWatchQLKeyCapFor: () => 500 },
  });
}

const calls: Array<{ op: string; args: Record<string, unknown> }> = [];
const commands = new Proxy({}, {
  get: (_t, op: string) => async (args: Record<string, unknown>) => {
    calls.push({ op, args });
    say(`    [command] ${op}(${JSON.stringify({ runId: args.runId, outcome: args.outcome, errorCode: args.errorCode, total: args.total, page: args.page })})`);
  },
});

function dispatcher({ context }: { context: any }) {
  const executor = {
    plan: (input: { runId: string; projectId: string }) => planService(context).plan(input),
    // Judge-page shim: the real context.load at the top, as instant-eval-judge-page.service.ts:200 does.
    judgePage: async (input: { runId: string; projectId: string }) => {
      await context.load({ projectId: input.projectId, runId: input.runId });
      return { rows: 0, matched: null, matchedByQuestion: {}, failed: 0, skipped: 0, inputTokens: 0, requests: 0,
        costNanoUsd: 0, routedInputTokens: 0, cursor: null, cursorSpanId: null, hasNextPage: false };
    },
    finish: async () => ({ costUsd: 0, priceUsd: 0 }),
    billLatePage: async () => ({ costUsd: 0, priceUsd: 0 }),
  };
  const deps = { executor, commands: () => commands };
  const store = new InMemoryProcessStore();
  const handlers = buildIntentHandlers({
    intents: {
      plan: { schema: data.instantEvalPlanIntentSchema, run: intents.createInstantEvalPlanHandler(deps) },
      judgePage: { schema: data.instantEvalJudgePageIntentSchema, run: intents.createInstantEvalJudgePageHandler(deps) },
    },
  });
  const outbox = new OutboxDispatcherService({
    store, handlers, maxAttempts: intents.INSTANT_EVAL_MAX_ATTEMPTS, processNames: ["instant_eval_processing"],
  });
  return { store, outbox };
}

async function enqueue(store: any, { runId, intentType, payload }: { runId: string; intentType: string; payload: any }) {
  await store.appendIntents({
    ref: { processName: "instant_eval_processing", projectId: PROJECT, processKey: runId },
    tenantId: PROJECT, sourceEventId: null, now: Date.now(),
    messages: [{ messageKey: `${runId}:${intentType}`, intentType, payload, traceCarrier: {} }],
  });
}

async function drain(store: any, outbox: any, runId: string, label: string) {
  const [msg] = await store.findMessagesByRef({ ref: { processName: "instant_eval_processing", projectId: PROJECT, processKey: runId } });
  const wait = Math.max(0, msg.nextAttemptAt - Date.now());
  if (wait > 0) { say(`  ...waiting ${wait}ms for nextAttemptAt (real clock)`); await new Promise((r) => setTimeout(r, wait + 20)); }
  const report = await outbox.runOnce({ now: Date.now() });
  const [after] = await store.findMessagesByRef({ ref: { processName: "instant_eval_processing", projectId: PROJECT, processKey: runId } });
  const attempts = store.findFailedAttempts({ processName: "instant_eval_processing", projectId: PROJECT, messageKey: `${runId}:${msg.intentType}` });
  say(`  ${label}: report=${JSON.stringify(report)}`);
  say(`  ${label}: message status=${after.status} attempts=${after.attempts} nextAttemptIn=${after.nextAttemptAt - Date.now()}ms`);
  if (attempts.length) say(`  ${label}: attempt log=${JSON.stringify(attempts.at(-1))}`);
}

async function insertRun(runId: string) {
  await runs.create({ id: runId, projectId: PROJECT, name: "proof 1344", sql: "SELECT TraceId FROM traces",
    parameters: {}, questions: [], plan: [], rowLimit: 10 });
  const rs = await ch.query({ query: "SELECT TenantId, RunId, Status FROM instant_eval_runs WHERE TenantId={t:String} AND RunId={r:String}",
    query_params: { t: PROJECT, r: runId }, format: "JSONEachRow" });
  say(`  [clickhouse] row now: ${JSON.stringify(await rs.json())}`);
}

const newRun = () => `instant_eval_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
const judgePayload = (runId: string) => ({ runId, projectId: PROJECT, page: 1, afterTraceId: null, afterSpanId: null, pageSize: 50, remaining: 10, keyColumns: ["TraceId"] });

say(`project (tenant) = ${PROJECT}; ClickHouse = 127.0.0.1:18123/proof1344 (private container)`);

say(`\n=== E1 direct: real InstantEvalRunContextService.load over real ClickHouse repo, row absent ===`);
{
  const runId = newRun();
  const ctx = contextService();
  try { await ctx.load({ projectId: PROJECT, runId }); say("  UNEXPECTED: load resolved"); }
  catch (e: any) {
    say(`  thrown: name=${e.name} code=${e.code} fault=${e.fault} retryable=${e.retryable} httpStatus=${e.httpStatus} retryAfterMs=${e.retryAfterMs} meta=${JSON.stringify(e.meta)}`);
    say(`  isOutboxRetryRefused(error) = ${isOutboxRetryRefused(e)}`);
  }
  await insertRun(runId);
  const loaded = await ctx.load({ projectId: PROJECT, runId });
  say(`  load after insert: row.id=${loaded.row.id} status=${loaded.row.status} caller.id=${loaded.caller.id}`);
}

say(`\n=== E2 plan intent via real outbox: row missing on attempt 1, inserted, attempt 2 (AC1, AC2) ===`);
{
  const runId = newRun(); calls.length = 0;
  const { store, outbox } = dispatcher({ context: contextService() });
  await enqueue(store, { runId, intentType: "plan", payload: { runId, projectId: PROJECT } });
  await drain(store, outbox, runId, "attempt 1");
  say(`  commands after attempt 1: ${JSON.stringify(calls.map((c) => c.op))}`);
  await insertRun(runId);
  await drain(store, outbox, runId, "attempt 2");
  say(`  commands total: ${JSON.stringify(calls.map((c) => c.op))}`);
}

say(`\n=== E3 plan intent, row never appears: attempts 1..3 (AC3a) ===`);
{
  const runId = newRun(); calls.length = 0;
  const { store, outbox } = dispatcher({ context: contextService() });
  await enqueue(store, { runId, intentType: "plan", payload: { runId, projectId: PROJECT } });
  for (const n of [1, 2, 3]) await drain(store, outbox, runId, `attempt ${n}`);
  say(`  commands total: ${JSON.stringify(calls)}`);
}

say(`\n=== E4 judgePage intent: row missing on attempt 1, inserted, attempt 2 (AC1 judge-page, AC2b) ===`);
{
  const runId = newRun(); calls.length = 0;
  const { store, outbox } = dispatcher({ context: contextService() });
  await enqueue(store, { runId, intentType: "judgePage", payload: judgePayload(runId) });
  await drain(store, outbox, runId, "attempt 1");
  say(`  commands after attempt 1: ${JSON.stringify(calls.map((c) => c.op))}`);
  await insertRun(runId);
  await drain(store, outbox, runId, "attempt 2");
  say(`  commands total: ${JSON.stringify(calls.map((c) => c.op))}`);
}

say(`\n=== E5 judgePage intent, row never appears: attempts 1..3 (AC3b) ===`);
{
  const runId = newRun(); calls.length = 0;
  const { store, outbox } = dispatcher({ context: contextService() });
  await enqueue(store, { runId, intentType: "judgePage", payload: judgePayload(runId) });
  for (const n of [1, 2, 3]) await drain(store, outbox, runId, `attempt ${n}`);
  say(`  commands total: ${JSON.stringify(calls)}`);
}

say(`\n=== E6 regression: customer-fault instant_eval_not_enabled (no query identity), row present (AC5) ===`);
{
  const runId = newRun(); calls.length = 0;
  await insertRun(runId);
  const { store, outbox } = dispatcher({ context: contextService({ identity: false }) });
  await enqueue(store, { runId, intentType: "plan", payload: { runId, projectId: PROJECT } });
  await drain(store, outbox, runId, "attempt 1");
  say(`  commands total: ${JSON.stringify(calls)}`);
}

say(`\n=== E7 REST GET over the real REST runtime + real reads service + real ClickHouse (AC4) ===`);
{
  const reads = InstantEvalReadsService.create({ runs, judgments: {} as never });
  const api = createApiFixture<InstantEvalApi>({
    getRun: async (input: { projectId: string; runId: string }) => toInstantEvalRunWire(await reads.getRun(input)),
  } as Partial<InstantEvalApi>);
  const hono = createRestRuntime({
    audit: { record: () => {} },
    authorization: restTestAuthorization(),
    identity: { authenticate: () => ({ actor: { type: "user" as const, id: "user-1" }, scope: { tier: "project" as const, id: PROJECT } }) },
  }).mount(instantEvalRest.router(), {
    app: () => api, credential: "project", onError: canonicalErrorResponse,
    middlewareContext: [bindMiddlewareContext(instantEvalRestCredential, () => ({ kind: "legacyProjectKey" as const }))],
  });
  const unknown = newRun();
  let res = await hono.request(`http://api.test/api/v1/instant-evals/${unknown}`);
  say(`  GET /api/v1/instant-evals/${unknown} -> HTTP ${res.status} ${await res.text()}`);
  const known = newRun();
  await insertRun(known);
  res = await hono.request(`http://api.test/api/v1/instant-evals/${known}`);
  const body: any = await res.json();
  say(`  GET /api/v1/instant-evals/${known} -> HTTP ${res.status} id=${body.id} status=${body.status}`);
  try { await reads.getRun({ projectId: PROJECT, runId: unknown }); } catch (e: any) {
    say(`  reads.getRun(unknown) threw name=${e.name} code=${e.code} fault=${e.fault} retryable=${e.retryable}`);
  }
}

const left = await ch.query({ query: "SELECT count() AS n FROM instant_eval_runs WHERE TenantId={t:String}", query_params: { t: PROJECT }, format: "JSONEachRow" });
say(`\nrows written under tenant ${PROJECT}: ${JSON.stringify(await left.json())}`);
await ch.close();
