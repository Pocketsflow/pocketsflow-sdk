import { Pocketsflow } from "pocketsflow";
import { env } from "wasp/server";

/**
 * A `pk_test_` key works in test mode (no real charges),
 * a `pk_live_` key takes real payments.
 */
export const pocketsflowApi = new Pocketsflow({
  apiKey: env.POCKETSFLOW_API_KEY,
});
