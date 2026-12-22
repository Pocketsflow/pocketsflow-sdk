import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { db } from "./db";

const DAY = 86_400_000;
const DAYS = 14;

/** Call this when the paid feature did its work. The home page draws it. */
export async function recordUse(userId: string, use: { name: string; credits: number }): Promise<void> {
  await db.insertInto("uses").values({ id: randomUUID(), userId, ...use, createdAt: new Date().toISOString() }).execute();
}

/** The last 14 days (in UTC), today last, and the newest uses. */
export async function usageFor(userId: string) {
  const day = sql<string>`substr(${sql.ref("createdAt")}, 1, 10)`;
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.now() - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
  const [counts, recent] = await Promise.all([
    db
      .selectFrom("uses")
      .select((eb) => [day.as("day"), eb.fn.countAll().as("count")])
      .where("userId", "=", userId)
      .where("createdAt", ">=", dates[0])
      .groupBy(day)
      .execute(),
    db.selectFrom("uses").selectAll().where("userId", "=", userId).orderBy("createdAt", "desc").limit(6).execute(),
  ]);
  const days = dates.map((date) => ({ date, count: Number(counts.find((row) => row.day === date)?.count ?? 0) }));
  const total = (from: number) => days.slice(from).reduce((sum, row) => sum + row.count, 0);
  return { days, recent, today: total(-1), week: total(-7), total: total(0) };
}
