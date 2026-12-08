import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Who has which subscription. A JSON file keeps the example dependency-free;
 * swap these functions for your database (one row per subscription, keyed by
 * Pocketsflow's subscriptionCustomerId, with your user id on it).
 */
export type Subscription = {
  id: string; // subscriptionCustomerId: one buyer's one subscription
  userId: string;
  offerId: string;
  status: string; // active, trialing, past_due, paused, canceled
  active: boolean; // what gates access
  cancelAtPeriodEnd: boolean;
  portalUrl?: string; // the buyer's self-service billing page
  updatedAt: string;
};
type Data = { subscriptions: Record<string, Subscription>; seenEvents: string[] };

const FILE = join(process.cwd(), ".data", "subscriptions.json");

function load(): Data {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as Data;
  } catch {
    return { subscriptions: {}, seenEvents: [] };
  }
}

function save(data: Data) {
  mkdirSync(dirname(FILE), { recursive: true });
  data.seenEvents = data.seenEvents.slice(-1000);
  writeFileSync(`${FILE}.tmp`, JSON.stringify(data, null, 2));
  renameSync(`${FILE}.tmp`, FILE);
}

export function getSubscription(id: string): Subscription | undefined {
  return load().subscriptions[id];
}

/** The user's subscription that grants access right now, if any. */
export function activeSubscriptionOf(userId: string): Subscription | undefined {
  const all = Object.values(load().subscriptions).filter((s) => s.userId === userId);
  return all.find((s) => s.active) ?? all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/** Applies one webhook event once (retries reuse the event id). */
export function applyOnce(eventId: string, apply: (subs: Record<string, Subscription>) => void): boolean {
  const data = load();
  if (data.seenEvents.includes(eventId)) return false;
  apply(data.subscriptions);
  data.seenEvents.push(eventId);
  save(data);
  return true;
}
