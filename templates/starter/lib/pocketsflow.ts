import { Pocketsflow } from "pocketsflow";

let client: Pocketsflow | undefined;

/** One client per server, created on first use (not at build time). Never import this in a client component. */
export function pocketsflow(): Pocketsflow {
  client ??= new Pocketsflow({
    apiKey: process.env.POCKETSFLOW_API_KEY ?? "",
    baseUrl: process.env.POCKETSFLOW_API_URL || undefined,
  });
  return client;
}
