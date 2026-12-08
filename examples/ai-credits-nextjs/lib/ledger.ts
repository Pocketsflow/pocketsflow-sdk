import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * The credits ledger. A JSON file keeps the example dependency-free;
 * swap these four functions for your database (one table of balances,
 * one table of grants keyed by order id).
 */
type Grant = { userId: string; credits: number; refunded: boolean };
type Data = { balances: Record<string, number>; grants: Record<string, Grant> };

const FILE = join(process.cwd(), ".data", "ledger.json");

function load(): Data {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as Data;
  } catch {
    return { balances: {}, grants: {} };
  }
}

function save(data: Data) {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(`${FILE}.tmp`, JSON.stringify(data, null, 2));
  renameSync(`${FILE}.tmp`, FILE);
}

export function balanceOf(userId: string): number {
  return load().balances[userId] ?? 0;
}

/** Adds the credits once per order: a retried webhook adds nothing. */
export function grantCredits(orderId: string, userId: string, credits: number): boolean {
  const data = load();
  if (data.grants[orderId]) return false;
  data.grants[orderId] = { userId, credits, refunded: false };
  data.balances[userId] = (data.balances[userId] ?? 0) + credits;
  save(data);
  return true;
}

/** Takes an order's credits back once. The balance never goes below 0. */
export function revokeCredits(orderId: string): boolean {
  const data = load();
  const grant = data.grants[orderId];
  if (!grant || grant.refunded) return false;
  grant.refunded = true;
  data.balances[grant.userId] = Math.max(0, (data.balances[grant.userId] ?? 0) - grant.credits);
  save(data);
  return true;
}

/** Spends credits for one unit of work. False when the balance is too low. */
export function spendCredits(userId: string, credits: number): boolean {
  const data = load();
  const balance = data.balances[userId] ?? 0;
  if (balance < credits) return false;
  data.balances[userId] = balance - credits;
  save(data);
  return true;
}
