import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type Dialect, Kysely, PostgresDialect, SqliteDialect } from "kysely";
import { Pool } from "pg";

/** Your payment tables. Better Auth keeps user, session, account and verification next to them. */
export interface Tables {
  /** One row per payment: an order, or a charge of a plan. */
  purchases: {
    id: string;
    userId: string;
    /** The product's key in pocketsflow.json. */
    product: string;
    /** In cents. */
    amount: number;
    currency: string;
    credits: number;
    licenseKey: string | null;
    /** Such as "Visa 4242", when they paid by card. */
    card: string | null;
    refunded: number;
    createdAt: string;
  };
  /** One row per subscriber, kept up to date by the webhook. */
  subscriptions: {
    id: string;
    userId: string;
    product: string;
    every: string;
    /** The offer they joined, which keeps its price when yours changes. */
    offer: string;
    status: string;
    /** 1 while the user has access. */
    active: number;
    cancelAtPeriodEnd: number;
    portalUrl: string | null;
    /** Unix seconds of the last event applied, so a late one never wins. */
    eventAt: number;
    createdAt: string;
  };
  /** Refunds of a plan's charge. They come without the charge's id, and can come before it. */
  refunds: {
    /** The webhook event, so a repeated one changes nothing. */
    id: string;
    userId: string;
    /** In cents. */
    amount: number;
    /** The payment it took back, once that is here. */
    purchase: string | null;
    createdAt: string;
  };
  credits: { userId: string; balance: number };
  /** One row each time someone uses the paid feature. */
  uses: { id: string; userId: string; name: string; credits: number; createdAt: string };
}

/** Postgres when DATABASE_URL is set, otherwise a file in .data. */
export const databaseType = process.env.DATABASE_URL ? "postgres" : "sqlite";

function sqlite(): Dialect {
  const folder = join(/* turbopackIgnore: true */ process.cwd(), ".data");
  mkdirSync(folder, { recursive: true });
  const file = new DatabaseSync(join(folder, "app.db"));
  file.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  return new SqliteDialect({
    database: {
      prepare(sql) {
        const query = file.prepare(sql);
        return {
          reader: query.columns().length > 0,
          all: (values) => query.all(...(values as never[])),
          run: (values) => query.run(...(values as never[])),
          iterate: (values) => query.iterate(...(values as never[])) as IterableIterator<unknown>,
        };
      },
      close: () => file.close(),
    },
  });
}

const connect = () =>
  new Kysely<Tables>({
    dialect: process.env.DATABASE_URL
      ? new PostgresDialect({ pool: new Pool({ connectionString: process.env.DATABASE_URL }) })
      : sqlite(),
  });

// One connection, also when Next.js reloads this file in development.
const store = globalThis as { db?: Kysely<Tables> };
export const db = (store.db ??= connect());
