import * as z from "zod";
import { paymentPlansSchema } from "../env";

export const pocketsflowEnvSchema = paymentPlansSchema.extend({
  POCKETSFLOW_API_KEY: z.string({ error: "POCKETSFLOW_API_KEY is required" }),
  POCKETSFLOW_WEBHOOK_SECRET: z.string({
    error: "POCKETSFLOW_WEBHOOK_SECRET is required",
  }),
});
