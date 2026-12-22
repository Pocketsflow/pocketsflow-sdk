/** Runs once when the server starts: creates or updates the tables. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { migrate } = await import("./lib/migrate");
  await migrate();
}
