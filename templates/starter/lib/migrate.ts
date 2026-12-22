import { getMigrations } from "better-auth/db/migration";
import { auth } from "./auth";
import { db } from "./db";

/** Creates what is missing and leaves the rest alone, so it is safe on every start. */
export async function migrate(): Promise<void> {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();

  await db.schema
    .createTable("purchases")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("userId", "text", (c) => c.notNull())
    .addColumn("product", "text", (c) => c.notNull())
    .addColumn("amount", "integer", (c) => c.notNull())
    .addColumn("currency", "text", (c) => c.notNull())
    .addColumn("credits", "integer", (c) => c.notNull())
    .addColumn("licenseKey", "text")
    .addColumn("card", "text")
    .addColumn("refunded", "integer", (c) => c.notNull())
    .addColumn("createdAt", "text", (c) => c.notNull())
    .execute();
  await db.schema.createIndex("purchases_user").ifNotExists().on("purchases").column("userId").execute();

  await db.schema
    .createTable("subscriptions")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("userId", "text", (c) => c.notNull())
    .addColumn("product", "text", (c) => c.notNull())
    .addColumn("every", "text", (c) => c.notNull())
    .addColumn("offer", "text", (c) => c.notNull())
    .addColumn("status", "text", (c) => c.notNull())
    .addColumn("active", "integer", (c) => c.notNull())
    .addColumn("cancelAtPeriodEnd", "integer", (c) => c.notNull())
    .addColumn("portalUrl", "text")
    .addColumn("eventAt", "integer", (c) => c.notNull())
    .addColumn("createdAt", "text", (c) => c.notNull())
    .execute();
  await db.schema.createIndex("subscriptions_user").ifNotExists().on("subscriptions").column("userId").execute();

  await db.schema
    .createTable("refunds")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("userId", "text", (c) => c.notNull())
    .addColumn("amount", "integer", (c) => c.notNull())
    .addColumn("purchase", "text")
    .addColumn("createdAt", "text", (c) => c.notNull())
    .execute();
  await db.schema.createIndex("refunds_user").ifNotExists().on("refunds").column("userId").execute();

  await db.schema
    .createTable("credits")
    .ifNotExists()
    .addColumn("userId", "text", (c) => c.primaryKey())
    .addColumn("balance", "integer", (c) => c.notNull())
    .execute();

  await db.schema
    .createTable("uses")
    .ifNotExists()
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("userId", "text", (c) => c.notNull())
    .addColumn("name", "text", (c) => c.notNull())
    .addColumn("credits", "integer", (c) => c.notNull())
    .addColumn("createdAt", "text", (c) => c.notNull())
    .execute();
  await db.schema.createIndex("uses_user").ifNotExists().on("uses").columns(["userId", "createdAt"]).execute();
}
