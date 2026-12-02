// Background worker placeholder. Jobs (reminders, emails, imports) arrive
// with pg-boss in a later milestone. It stays up so `docker compose up`
// shows the final service layout, and exits cleanly on SIGTERM.
console.log("Clientoro worker started. No jobs are registered yet.");

const keepAlive = setInterval(() => {}, 60_000);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    clearInterval(keepAlive);
    console.log(`Worker received ${signal}, exiting.`);
    process.exit(0);
  });
}
