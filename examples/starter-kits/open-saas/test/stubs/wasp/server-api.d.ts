import type { Request, Response } from "express";
import type { PrismaClient } from "@prisma/client";
export type PaymentsWebhook = (
  req: Request,
  res: Response,
  context: { entities: { User: PrismaClient["user"]; ProcessedWebhookEvent: PrismaClient["processedWebhookEvent"] } },
) => void | Promise<unknown>;
