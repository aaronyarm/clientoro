import { PgBoss } from "pg-boss";
import { getDb } from "@/db/client";
import { runInvoiceReminders } from "@/lib/billing/reminders";
import { getMailer } from "@/lib/email/server";
import { publicUrl } from "@/lib/public-url";
import { readOnlyWorkspaceIds } from "@/lib/subscription/access";
import { accessConfig } from "@/lib/subscription/config";
import { tick } from "@/lib/workflows/engine";

/**
 * Background worker (docker compose service "worker"). pg-boss keeps its own
 * tables in the "pgboss" schema of the same database and runs each schedule
 * once across all workers.
 *
 * `node dist/worker.mjs --once` runs one workflow tick and exits, without
 * pg-boss. The end-to-end tests use it.
 */
const REMINDERS = "invoice-reminders";
const WORKFLOWS = "workflow-tick";

const deps = () => ({ mailer: getMailer(), url: publicUrl });

async function workflowTick() {
  const db = getDb();
  const result = await tick(db, deps(), new Date(), await readOnlyWorkspaceIds(db, accessConfig()));
  if (result.started || result.steps) {
    console.log(`[worker] workflows: ${result.started} runs started, ${result.steps} steps taken`);
  }
  return result;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  if (process.argv.includes("--once")) {
    const result = await workflowTick();
    console.log(JSON.stringify(result));
    process.exit(0);
  }

  const boss = new PgBoss(connectionString);
  boss.on("error", (error) => console.error("[worker] pg-boss error:", error.message));
  await boss.start();
  await boss.createQueue(REMINDERS);
  await boss.createQueue(WORKFLOWS);
  await boss.schedule(REMINDERS, "15 * * * *");
  // Every minute: start runs for new events and advance runs that are due.
  // The engine's row locks make overlapping ticks safe.
  await boss.schedule(WORKFLOWS, "* * * * *");
  await boss.work(REMINDERS, async () => {
    const db = getDb();
    const paused = await readOnlyWorkspaceIds(db, accessConfig());
    const run = await runInvoiceReminders(
      db,
      getMailer(),
      new Date(),
      (token) => publicUrl(`/p/invoice/${token}`),
      paused,
    );
    console.log(
      `[worker] reminders: ${run.checked} open, ${run.reminded} sent, ${run.lateFees} late fees, ${run.failed} failed`,
    );
  });
  await boss.work(WORKFLOWS, async () => {
    await workflowTick();
  });
  console.log("Clientoro worker started: workflows every minute, invoice reminders every hour.");

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      console.log(`Worker received ${signal}, stopping.`);
      await boss.stop({ graceful: true, timeout: 10_000 });
      process.exit(0);
    });
  }
}

main().catch((error) => {
  const cause =
    error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : "";
  console.error("[worker] failed:", error instanceof Error ? error.message : error, cause);
  process.exit(1);
});
