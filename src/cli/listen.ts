/**
 * `pocketsflow listen`: real webhook events from your account, delivered to
 * the app on this computer. No tunnel.
 *
 * It registers a temporary endpoint that Pocketsflow itself answers, reads
 * what was sent there and passes the same body on to localhost, signed with
 * the app's own secret. The endpoint is removed when you stop.
 */
import * as crypto from 'node:crypto';
import type { Pocketsflow } from '../client';
import type { WebhookDelivery, WebhookEvent } from '../types';
import { WEBHOOK_EVENTS } from '../types';
import { type Flags, openSession, str } from './config';
import { ENDPOINT_EVENTS, localWebhookSecret, sendTestEvent } from './events';
import { WEBHOOK_PATH, detectProject, loadEnv } from './project';
import { c, clean, endRail, fail, info, interactive, intro, pad, spin, text, warn } from './ui';

const DESCRIPTION = 'Pocketsflow CLI: npx pocketsflow listen';
const PATH = '/webhooks/listen/';
const OVERLAP_MS = 15_000;
const STALE_MS = 24 * 60 * 60 * 1000;

export function pickEvents(wanted?: string): WebhookEvent[] {
  if (!wanted) return ENDPOINT_EVENTS;
  if (wanted === 'all') return [...WEBHOOK_EVENTS];
  const names = wanted.split(',').map((name) => name.trim()).filter(Boolean);
  const unknown = names.filter((name) => !(WEBHOOK_EVENTS as readonly string[]).includes(name));
  if (!names.length || unknown.length) {
    throw new Error(`Unknown event ${unknown.map((name) => `"${clean(name)}"`).join(', ') || '""'}. Every name: https://docs.pocketsflow.com/api-webhooks/events`);
  }
  return names as WebhookEvent[];
}

/** Where events go. Only this computer: the body holds buyers' details. */
export function localTarget(flags: Flags, port: number): string {
  const raw = str(flags.url) ?? `http://localhost:${str(flags.port) ?? port}${WEBHOOK_PATH}`;
  let url: URL;
  try {
    url = new URL(/^https?:/.test(raw) ? raw : `http://${raw}`);
  } catch {
    throw new Error(`"${raw}" is not an address.`);
  }
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && !url.hostname.endsWith('.localhost')) {
    throw new Error('listen only sends to this computer. For a deployed app: npx pocketsflow webhook https://…');
  }
  if (url.pathname === '/') url.pathname = WEBHOOK_PATH;
  return url.toString();
}

/** Endpoints a closed terminal left behind. */
async function sweep(client: Pocketsflow): Promise<void> {
  const hooks = await client.webhooks.list();
  const old = hooks.filter(
    (hook) =>
      hook.description === DESCRIPTION &&
      hook.url.includes(PATH) &&
      Date.now() - new Date(hook.createdAt ?? 0).getTime() > STALE_MS
  );
  await Promise.all(old.map((hook) => client.webhooks.delete(hook._id).catch(() => undefined)));
}

/**
 * What already arrived. Two deliveries can share a millisecond and one can be
 * saved late, so each question starts a little before the newest one and names
 * the ids it has.
 */
export class Seen {
  private newest: number;
  private readonly recent = new Map<string, number>();
  constructor(start = Date.now() - 5000) {
    this.newest = start;
  }
  add(id: string, sentDate?: string): void {
    const at = sentDate ? Date.parse(sentDate) : NaN;
    this.recent.set(id, Number.isNaN(at) ? this.newest : at);
    if (at > this.newest) this.newest = at;
  }
  private from(): number {
    const newest = [...this.recent.values()].sort((a, b) => b - a);
    // The API takes 200 ids at most.
    const start = this.recent.size ? this.newest - OVERLAP_MS : this.newest;
    return newest.length >= 200 ? Math.max(start, newest[199]) : start;
  }
  after(): string {
    return new Date(this.from()).toISOString();
  }
  ids(): string[] {
    const from = this.from();
    for (const [id, at] of this.recent) if (at < from) this.recent.delete(id);
    return [...this.recent.keys()].slice(-200);
  }
}

/** The log is newest first: read back to what already arrived, then hand it over oldest first. */
export async function missed(read: (page: number) => Promise<WebhookDelivery[]>, seen: Pick<Seen, 'after' | 'ids'>): Promise<WebhookDelivery[]> {
  const from = Date.parse(seen.after());
  const had = new Set(seen.ids());
  const at = (delivery: WebhookDelivery) => Date.parse(delivery.sentDate ?? '') || Infinity;
  const found = new Map<string, WebhookDelivery>();
  for (let page = 1; ; page++) {
    const batch = await read(page);
    for (const delivery of batch) if (!had.has(delivery._id) && at(delivery) >= from) found.set(delivery._id, delivery);
    const oldest = batch[batch.length - 1];
    if (batch.length < 50 || at(oldest) < from) return [...found.values()].reverse();
  }
}

/** Waits up to 25 seconds for new deliveries, or reads the log on an API that cannot wait. */
async function next(client: Pocketsflow, id: string, seen: Seen, signal: { waits: boolean }): Promise<WebhookDelivery[]> {
  if (signal.waits) {
    try {
      const found = await client.request<{ deliveries: WebhookDelivery[] }>('GET', `/webhooks/${encodeURIComponent(id)}/listen`, {
        params: { after: seen.after(), skip: seen.ids().join(','), wait: 25 },
      });
      return found.deliveries;
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error;
      signal.waits = false;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 3000));
  return missed(async (page) => (await client.webhooks.deliveries.list({ webhookId: id, page, pageSize: 50 })).deliveredWebhooks, seen);
}

const time = () => new Date().toLocaleTimeString('en-GB');

export async function listen(flags: Flags): Promise<number> {
  const project = detectProject(process.cwd());
  const env = project ? loadEnv(project) : {};
  const target = localTarget(flags, project?.devPort ?? 3000);
  const events = pickEvents(str(flags.events));
  const session = openSession(flags);
  const { client } = session;

  intro('pocketsflow listen', `${session.mode} mode`);
  let secret = env.POCKETSFLOW_WEBHOOK_SECRET;
  const hook = await spin(
    'Connecting',
    async () => {
      await sweep(client).catch(() => undefined);
      return client.webhooks.create({
        url: `${session.apiUrl}${PATH}${crypto.randomBytes(12).toString('hex')}`,
        events,
        description: DESCRIPTION,
      });
    },
    () => `Listening ${c.dim('→')} ${c.accent(target)}`
  );
  if (!secret) {
    secret = localWebhookSecret();
    info('Your app has no webhook secret yet. Add this line to its .env and restart it:');
    text(c.accent(`POCKETSFLOW_WEBHOOK_SECRET=${secret}`));
  }
  if (!flags.quiet) info(session.mode === 'test' ? 'Pay a test checkout and watch it arrive: npx pocketsflow link' : 'Real sales arrive here as they happen.');
  if (!flags.quiet) info('Ctrl+C to stop.');
  if (interactive()) text();

  let stopping = false;
  const stop = async (code: number) => {
    if (stopping) return;
    stopping = true;
    // The terminal's own "^C" goes.
    if (interactive()) process.stdout.write('\r\u001b[2K');
    await Promise.race([client.webhooks.delete(hook.id).catch(() => undefined), new Promise((r) => setTimeout(r, 4000))]);
    endRail('Stopped. The temporary webhook is gone.');
    process.exit(code);
  };
  process.on('SIGINT', () => void stop(0));
  process.on('SIGTERM', () => void stop(0));

  const seen = new Set<string>();
  const signal = { waits: true };
  const arrived = new Seen();
  let problems = 0;
  while (!stopping) {
    let found: WebhookDelivery[];
    try {
      found = await next(client, hook.id, arrived, signal);
      problems = 0;
    } catch (error) {
      if (stopping) break;
      problems++;
      if (problems === 3) warn(`No answer from Pocketsflow (${clean((error as Error).message)}). Still trying.`);
      if (problems >= 20) {
        fail('Lost the connection. Run the command again.');
        await stop(1);
      }
      await new Promise((resolve) => setTimeout(resolve, Math.min(15_000, 1000 * problems)));
      continue;
    }
    for (const delivery of found) {
      arrived.add(delivery._id, delivery.sentDate);
      // A retry of the same event is one event here.
      const key = delivery.eventId ?? delivery._id;
      if (seen.has(key) || !delivery.webhookData) continue;
      seen.add(key);
      await deliver(delivery, target, secret);
    }
  }
  return 0;
}

/** Seconds between tries, long enough for an app to start or restart. */
const RETRIES = [2, 5, 10, 20, 40];

/** An event the app could not take is sent again, next to the new ones. */
async function deliver(delivery: WebhookDelivery, target: string, secret: string, tried = 0): Promise<void> {
  const wait = RETRIES[tried];
  if ((await forward(delivery, target, secret, wait)) || wait === undefined) return;
  setTimeout(() => void deliver(delivery, target, secret, tried + 1), wait * 1000);
}

/** False when sending it again can help: the app is down or failed. A refusal (4xx) is an answer. */
export async function forward(delivery: WebhookDelivery, target: string, secret: string, wait?: number): Promise<boolean> {
  const name = pad(clean(delivery.event), 30);
  const again = wait === undefined ? '' : c.dim(`, again in ${wait} s`);
  try {
    const { status, body } = await sendTestEvent(target, secret, delivery.webhookData!, {
      type: delivery.event,
      id: delivery.eventId ?? delivery._id,
    });
    const good = status >= 200 && status < 300;
    text(`${c.dim(time())}  ${good ? c.green('✓') : c.red('✗')} ${name} ${good ? c.green(String(status)) : c.red(String(status))}${status >= 500 ? again : ''}`);
    if (status === 400 && /signature/i.test(body)) info('The app has another POCKETSFLOW_WEBHOOK_SECRET. Restart it after changing its .env.');
    else if (!good && body && wait === undefined) info(clean(body));
    return status < 500;
  } catch {
    text(`${c.dim(time())}  ${c.red('✗')} ${name} ${c.red('app not running')}${again}`);
    if (wait === undefined) info(`Nothing answers on ${target}. Start your app, then: npx pocketsflow trigger ${clean(delivery.event)}`);
    return false;
  }
}
