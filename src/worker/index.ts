import { PgBoss } from "pg-boss";
import { getDb } from "@/db/client";
import { runInvoiceReminders } from "@/lib/billing/reminders";
import { getMailer } from "@/lib/email/server";
import { publicUrl } from "@/lib/public-url";

/**
 * Background worker (docker compose service "worker"). pg-boss keeps its own
 * tables in the "pgboss" schema of the same database and runs each schedule
 * once across all workers.
 */
const REMINDERS = "invoice-reminders";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const boss = new PgBoss(connectionString);
  boss.on("error", (error) => console.error("[worker] pg-boss error:", error.message));
  await boss.start();
  await boss.createQueue(REMINDERS);
  await boss.schedule(REMINDERS, "15 * * * *");
  await boss.work(REMINDERS, async () => {
    const run = await runInvoiceReminders(getDb(), getMailer(), new Date(), (token) =>
      publicUrl(`/p/invoice/${token}`),
    );
    console.log(
      `[worker] reminders: ${run.checked} open, ${run.reminded} sent, ${run.lateFees} late fees, ${run.failed} failed`,
    );
  });
  console.log("Clientoro worker started: invoice reminders run every hour.");

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      console.log(`Worker received ${signal}, stopping.`);
      await boss.stop({ graceful: true, timeout: 10_000 });
      process.exit(0);
    });
  }
}

main().catch((error) => {
  console.error("[worker] failed to start:", error instanceof Error ? error.message : error);
  process.exit(1);
});
