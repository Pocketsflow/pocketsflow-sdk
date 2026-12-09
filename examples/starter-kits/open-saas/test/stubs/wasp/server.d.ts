import type { PrismaClient as RealPrismaClient } from "@prisma/client";
import type { RequestHandler } from "express";
export type PrismaClient = RealPrismaClient;
export declare const env: Record<string, string> & {
  POCKETSFLOW_API_KEY: string; POCKETSFLOW_WEBHOOK_SECRET: string;
  STRIPE_API_KEY: string; STRIPE_WEBHOOK_SECRET: string;
  PAYMENTS_HOBBY_SUBSCRIPTION_PLAN_ID: string; PAYMENTS_PRO_SUBSCRIPTION_PLAN_ID: string; PAYMENTS_CREDITS_10_PLAN_ID: string;
};
export declare const config: { frontendUrl: string };
export type MiddlewareConfig = Map<string, RequestHandler>;
export type MiddlewareConfigFn = (middlewareConfig: MiddlewareConfig) => MiddlewareConfig;
