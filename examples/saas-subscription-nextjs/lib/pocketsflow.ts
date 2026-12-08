import { Pocketsflow } from "pocketsflow";

let client: Pocketsflow | undefined;

/** One client per server process, created on first use (not at build time). */
export function pocketsflow(): Pocketsflow {
  client ??= new Pocketsflow({
    apiKey: process.env.POCKETSFLOW_API_KEY ?? "",
    // Leave unset in your app. Only used to point the example at another API.
    baseUrl: process.env.POCKETSFLOW_API_URL || undefined,
  });
  return client;
}
