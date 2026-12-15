/**
 * @vitest-environment node
 * R16 proof harness (never committed): a real memory refusal on a real ClickHouse, run once on a
 * shared route and once on a private one, counted by the real run telemetry into a real meter
 * provider, then rendered by the real Prometheus pull reader. Prints the lwql_queries_total lines.
 */
import { DEFAULT_LWQL_RESOURCE_LIMITS } from "@langwatch/analytics-contract/langwatch-ql-limits";
import { activateMetrics, deactivateMetrics } from "@langwatch/observability/metrics";
import { PrometheusPullReader } from "../../../../../../packages/observability/src/node/prometheus-exposition.ts";
import { metrics } from "@opentelemetry/api";
import { MeterProvider } from "../../../../../../packages/observability/node_modules/@opentelemetry/sdk-metrics";
import { appendFileSync } from "node:fs";

import { afterAll, beforeAll, it } from "vitest";

import { EVERY_CATALOGUE_PERMISSION } from "../../app/__tests__/analytics.fixture.ts";
import { LangWatchQLViewProvisioningService } from "../../features/provisioning/services/langwatch-ql-view-provisioning.service.ts";
import { SHIPPED_LWQL_DEDUP } from "../../features/provisioning/services/langwatch-ql-view-statements.service.ts";
import { ClickHouseLangWatchQLExecutorRepository } from "../../repositories/clickhouse/clickhouse.langwatch-ql-executor.repository.ts";
import { RoutedLangWatchQLExecutorRepository } from "../../repositories/clickhouse/clickhouse.langwatch-ql-routed-executor.repository.ts";
import { privateReaderOf } from "../../rules/lwql-private-reader.rules.ts";
import { LWQL_VIEW_CATALOG } from "../../rules/lwql-view-catalog.rules.ts";
import { LangWatchQLRunTelemetryService } from "../../services/langwatch-ql-run-telemetry.service.ts";
import { LangWatchQLService } from "../../services/langwatch-ql.service.ts";
import {
  type LangWatchQLClickHouseHarness,
  startLangWatchQLClickHouse,
  TENANT_A,
} from "./lwql-clickhouse-harness.ts";

const VIEWS = LWQL_VIEW_CATALOG.filter((view) => view.name === "traces");
const TENANT = TENANT_A.tenantId;
const READ = "SELECT Attributes['laze.agent.name'] AS agent, count() AS n FROM traces GROUP BY agent";

const emit = (line: string) => appendFileSync(String(process.env.R16_OUT), `${line}\n`);

let harness: LangWatchQLClickHouseHarness;
let reader: PrometheusPullReader;
let provider: MeterProvider;

beforeAll(async () => {
  reader = new PrometheusPullReader();
  provider = new MeterProvider({ readers: [reader] });
  metrics.setGlobalMeterProvider(provider);
  activateMetrics();
  harness = await startLangWatchQLClickHouse({ suite: "r16_target_label", facts: "migrated" });
  const { names, factDatabase: facts } = harness;
  await harness.applyAsAdmin([
    ...LangWatchQLViewProvisioningService.create().setupStatements({
      names,
      sourceDatabase: facts,
      views: VIEWS,
      dedup: SHIPPED_LWQL_DEDUP,
    }),
    `INSERT INTO ${facts}.trace_summaries (ProjectionId, TenantId, TraceId, Version, OccurredAt, ` +
      `CreatedAt, UpdatedAt, TraceName, Attributes, _retention_days) ` +
      `SELECT concat('t-', toString(number)), '${TENANT}', concat('t-', toString(number)), '1', ` +
      `now64(3) - toIntervalSecond(number), now64(3) - toIntervalSecond(number), now64(3), ` +
      `'trace', map('laze.agent.name', concat('agent-', toString(number % 7)), ` +
      `'padding', repeat('x', 512)), 0 FROM numbers(2000)`,
  ]);
}, 600_000);

afterAll(async () => {
  await harness?.stop();
  await provider?.shutdown();
  metrics.disable();
  deactivateMetrics();
});

it("prints lwql_queries_total for a memory refusal on a shared and on a private route", async () => {
  const connection = {
    ...harness.restrictedConnection(),
    database: harness.names.database,
    tenantSetting: harness.names.tenantSetting,
  };
  const telemetry = LangWatchQLRunTelemetryService.create({ queryHashKey: new Uint8Array(32) });
  const phases = [
    { name: "answered", limits: DEFAULT_LWQL_RESOURCE_LIMITS, sql: "SELECT count() AS n FROM traces" },
    {
      name: "over memory",
      limits: {
        ...DEFAULT_LWQL_RESOURCE_LIMITS,
        maxMemoryUsageBytes: 1_000_000,
        maxBytesBeforeExternalGroupBy: 0,
        maxBytesBeforeExternalSort: 0,
      },
      sql: READ,
    },
  ];
  // One phase per process: ClickHouse keeps a user's profile, so a later change would not bite.
  const phase = phases.find(({ name }) => name === process.env.R16_PHASE)!;
  await harness.applyAccessModel({ views: VIEWS, limits: phase.limits });
  {
  for (const kind of ["shared", "private"] as const) {
    const router = RoutedLangWatchQLExecutorRepository.create({
      connection,
      privateReader: ({ organizationId }) => privateReaderOf({ keyPepper: "p", organizationId }),
      route: () =>
        Promise.resolve(
          kind === "shared"
            ? { kind: "shared" as const }
            : {
                kind: "private" as const,
                organizationId: "org-proof",
                url: `https://u:p@private.invalid:8443/${harness.names.database}`,
              },
        ),
      // Both dial the one real server, as the restricted identity; only the route differs.
      createExecutor: ({ target }) =>
        ClickHouseLangWatchQLExecutorRepository.create({ connection, target }),
    });
    const service = LangWatchQLService.create({
      runTelemetry: telemetry,
      placement: { admit: () => Promise.resolve() },
      executor: router,
      database: harness.names.database,
      views: VIEWS,
    });
    const run = { caller: "dashboard_widget" as const };
    // As analytics.app.ts's ResolvedProjectIds: the run leaves the target its route chose here.
    const placement = { target: "shared" as "shared" | "private" };
    // As analytics.app.ts's executeLangWatchQL does: every refusal is counted by recordFailed.
    await service
      .executeForProjects({
        projects: [{ id: TENANT, lwqlKey: TENANT_A.rawSecret }],
        protections: { catalogue: EVERY_CATALOGUE_PERMISSION },
        sql: phase.sql,
        telemetry: run,
        ...({ placement } as object),
      })
      .then(
        () => emit(`[${phase.name}] [${kind}] answered`),
        (error: unknown) => {
          emit(`[${phase.name}] [${kind}] refused: ${(error as { code?: string }).code}`);
          telemetry.recordFailed({ telemetry: run, sql: READ, error, ...({ target: placement.target } as object) });
        },
      );
    await router.close();
  }
  }
  emit(`commit: ${process.env.R16_SHA}`);
  const { body } = await reader.read();
  emit(
    "--- exposition ---\n" +
      body
        .split("\n")
        .filter((line) => line.includes("lwql_queries_total"))
        .join("\n"),
  );
}, 300_000);
