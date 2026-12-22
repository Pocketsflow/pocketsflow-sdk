/** The everyday commands: stats, orders, products, customers, balance, link, open. */
import { spawnSync } from 'node:child_process';
import type { Pocketsflow } from '../client';
import type { Payment, Product, SubscriptionOffer, User } from '../types';
import { openBrowser } from './auth';
import { type Flags, type Session, dashboardUrl, openSession, readConfig, DEFAULT_API_URL, str } from './config';
import {
  type Choice,
  ask,
  bar,
  c,
  clean,
  fail,
  gap,
  info,
  intro,
  ok,
  outro,
  pad,
  select,
  spin,
  step,
  table,
  text,
  warn,
} from './ui';

export const json = (value: unknown): number => {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  return 0;
};

export function money(amount: number | undefined, currency = 'USD'): string {
  const value = Number(amount ?? 0);
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(value);
  } catch {
    return `${value.toFixed(2)} ${clean(currency)}`;
  }
}
const count = (value: number) => new Intl.NumberFormat('en-US').format(value);
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;

function when(iso?: string): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' as const } : { year: 'numeric' as const }),
  }).format(date);
}

function limitOf(flags: Flags, fallback: number): number {
  const raw = str(flags.limit);
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 100) throw new Error('--limit is a number from 1 to 100.');
  return Number(raw);
}

const label = (session: Session) => `${session.mode} mode`;
const list = <T>(value: T[] | unknown): T[] => (Array.isArray(value) ? value : []);

// ---------------------------------------------------------------------------
// stats
// ---------------------------------------------------------------------------

export async function stats(flags: Flags): Promise<number> {
  const session = openSession(flags);
  const days = str(flags.days) ?? '30';
  if (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 365) throw new Error('--days is a number from 1 to 365.');
  const to = new Date();
  const from = new Date(to.getTime() - Number(days) * 86_400_000);
  const read = () => session.client.analytics.preview({ from: from.toISOString(), to: to.toISOString() });
  if (flags.json) return json(await read());

  intro('pocketsflow stats', label(session));
  const report = await spin('Adding up your numbers', read, () => c.bold(`Last ${plural(Number(days), 'day')}`));
  const { funnel, topSource, mrr } = report;
  text(`${c.bold(c.green(money(funnel.revenue, report.currency)))} ${c.dim(`from ${plural(funnel.paid, 'sale')}`)}`);
  gap();
  const stages: Array<[string, number]> = [
    ['Visits', funnel.visits],
    ['Product views', funnel.productViews],
    ['Checkouts', funnel.checkouts],
    ['Paid', funnel.paid],
  ];
  const max = Math.max(...stages.map(([, n]) => n));
  for (const [name, n] of stages) text(`${pad(name, 14)} ${bar(n, max, 28)} ${count(n)}`);
  if (topSource || mrr) gap();
  if (topSource) text(`${pad('Top source', 14)} ${clean(topSource.key)} ${c.dim(money(topSource.netRevenue, report.currency))}`);
  if (mrr) text(`${pad('Monthly', 14)} ${money(mrr.mrr, report.currency)} ${c.dim(`from ${plural(mrr.subscribers, 'subscriber')}`)}`);
  if (!max) info('No visits yet. Get a link to share: npx pocketsflow link');
  gap();
  outro('Done.');
  return 0;
}

// ---------------------------------------------------------------------------
// orders
// ---------------------------------------------------------------------------

export const orderStatus = (payment: Payment): string =>
  payment.isDisputed ? c.red('disputed') : payment.isRefunded ? c.yellow('refunded') : c.green('paid');

/** Product and plan names by id. */
export async function catalog(client: Pocketsflow) {
  const [products, offers] = await Promise.all([client.products.list(), client.subscriptionOffers.list()]);
  return { products: list<Product>(products), offers: list<SubscriptionOffer>(offers) };
}

export async function orders(flags: Flags): Promise<number> {
  const session = openSession(flags);
  const limit = limitOf(flags, 10);
  const read = () => session.client.payments.list({ pageSize: limit });
  if (flags.json) return json((await read()).payments);

  intro('pocketsflow orders', label(session));
  const [found, items] = await spin(
    'Reading your orders',
    () => Promise.all([read(), catalog(session.client)]),
    ([page]) => c.bold(page.pagination.totalCount ? `Latest ${plural(page.payments.length, 'order')} of ${count(page.pagination.totalCount)}` : 'No orders yet')
  );
  if (found.payments.length) {
    const names = new Map([...items.products, ...items.offers].map((item) => [item._id, item.name]));
    table(
      ['When', 'What', 'Buyer', 'Amount', 'Status'],
      found.payments.map((payment) => [
        when(payment.createdAt),
        clean(names.get(payment.productId || payment.subscriptionId || '') ?? 'Deleted product'),
        clean(payment.buyerEmail),
        money(payment.amount, payment.currency),
        orderStatus(payment),
      ]),
      { right: [3] }
    );
  } else info('Get a link to share: npx pocketsflow link');
  gap();
  outro('Done.');
  return 0;
}

// ---------------------------------------------------------------------------
// customers
// ---------------------------------------------------------------------------

export async function customers(flags: Flags): Promise<number> {
  const session = openSession(flags);
  const limit = limitOf(flags, 10);
  const read = async () => list<any>(await session.client.customers.list({ sortBy: 'createdAt', sortOrder: 'desc' }));
  if (flags.json) return json((await read()).slice(0, limit));

  intro('pocketsflow customers', label(session));
  const found = await spin('Reading your customers', read, (all) => c.bold(all.length ? plural(all.length, 'customer') : 'No customers yet'));
  if (found.length) {
    table(
      ['Since', 'Email', 'Country', 'Orders'],
      found
        .slice(0, limit)
        .map((person) => [when(person.createdAt), clean(person.buyerEmail), clean(person.country), count(person.numberOfOrders ?? 0)]),
      { right: [3] }
    );
  }
  gap();
  outro('Done.');
  return 0;
}

// ---------------------------------------------------------------------------
// balance
// ---------------------------------------------------------------------------

export async function balance(flags: Flags): Promise<number> {
  const session = openSession(flags);
  const read = () => Promise.all([session.client.payouts.balance(), session.client.payouts.status()]);
  if (flags.json) {
    const [amounts, status] = await read();
    return json({ balance: amounts, status });
  }
  intro('pocketsflow balance', label(session));
  const [amounts, status] = await spin('Reading your balance', read, () => c.bold('Balance'));
  const currency = amounts.targetCurrency;
  text(`${pad('Ready to withdraw', 20)} ${c.bold(c.green(money(amounts.available, currency)))}`);
  text(`${pad('On its way', 20)} ${money(amounts.pending, currency)}`);
  gap();
  step('Payouts');
  if (status.actionRequired) {
    warn(clean(status.message));
    if (status.actionUrl) text(c.accent(clean(status.actionUrl)));
  } else info(clean(status.message));
  gap();
  outro(`Withdraw at ${dashboardUrl(session.apiUrl)}/payouts`);
  return 0;
}

// ---------------------------------------------------------------------------
// products
// ---------------------------------------------------------------------------

const PER: Record<string, string> = { weekly: '/week', monthly: '/month', yearly: '/year' };

export interface Item {
  id: string;
  name: string;
  slug?: string;
  published: boolean;
  price: string;
}

export function toItems(found: { products: Product[]; offers: SubscriptionOffer[] }, currency: string): Item[] {
  return [
    ...found.products.map((p) => ({
      id: p._id,
      name: clean(p.name),
      slug: p.slug,
      published: p.published !== false,
      price: money(p.price, p.priceCurrency || currency),
    })),
    ...found.offers.map((o) => ({
      id: o._id,
      name: clean(o.name),
      slug: o.slug,
      published: o.published !== false,
      price: `${money(o.price, currency)}${PER[o.frequency] ?? ''}`,
    })),
  ];
}

export async function products(flags: Flags, action?: string): Promise<number> {
  if (action === 'create' || action === 'new' || action === 'add') return createProduct(flags);
  if (action && action !== 'list') {
    fail(`Unknown: products ${clean(action)}. Try products or products create.`);
    return 1;
  }
  const session = openSession(flags);
  if (flags.json) return json(await catalog(session.client));
  intro('pocketsflow products', label(session));
  const [user, found] = await spin(
    'Reading your products',
    () => Promise.all([session.client.users.me(), catalog(session.client)]),
    ([, all]) => c.bold(plural(all.products.length + all.offers.length, 'product'))
  );
  const items = toItems(found, user.currency);
  const limit = limitOf(flags, 20);
  if (items.length) {
    table(
      ['Name', 'Price', 'Status', 'Id'],
      items.slice(0, limit).map((item) => [item.name, item.price, item.published ? c.green('live') : c.dim('draft'), c.dim(item.id)]),
      { right: [1] }
    );
    if (items.length > limit) info(`${items.length - limit} more: --limit ${Math.min(100, items.length)}`);
  } else info('Create one: npx pocketsflow products create');
  gap();
  outro('Done.');
  return 0;
}

export const validPrice = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;
type Billing = 'once' | 'monthly' | 'yearly';

/** The product someone describes, from flags or by asking. */
export async function describeProduct(flags: Flags, currency = 'USD', auto = false) {
  const name =
    str(flags.name) ??
    (auto ? 'Pro' : await ask('What are you selling?', { default: 'Pro', validate: (v) => (v.trim() ? null : 'Give it a name') }));
  const typed =
    str(flags.price) ??
    (auto ? '19' : await ask(`Price in ${currency}`, { default: '19', validate: (v) => (validPrice(v) ? null : 'A price like 19 or 9.99') }));
  if (!validPrice(typed)) throw new Error(`"${typed}" is not a price.`);
  const flag = str(flags.billing);
  if (flag && !['once', 'monthly', 'yearly'].includes(flag)) throw new Error('--billing is once, monthly or yearly.');
  const billing =
    (flag as Billing | undefined) ??
    (auto
      ? 'once'
      : await select<Billing>('How do buyers pay?', [
          { label: 'Once', value: 'once' },
          { label: 'Every month', value: 'monthly' },
          { label: 'Every year', value: 'yearly' },
        ]));
  return { name, price: Number(typed), billing };
}

export async function saveProduct(
  client: Pocketsflow,
  wanted: { name: string; price: number; billing: Billing },
  published = true
): Promise<Product | SubscriptionOffer> {
  const { name, price, billing } = wanted;
  return billing === 'once'
    ? client.products.create({ name, price, published })
    : client.subscriptionOffers.create({ name, price, frequency: billing, published });
}

async function createProduct(flags: Flags): Promise<number> {
  const session = openSession(flags);
  if (flags.json) {
    if (!str(flags.name) || !str(flags.price)) throw new Error('With --json, pass --name and --price.');
    return json(await saveProduct(session.client, await describeProduct(flags, undefined, true), !flags.draft));
  }
  intro('pocketsflow products create', label(session));
  const user = await session.client.users.me();
  const wanted = await describeProduct(flags, user.currency);
  const saved = await spin(
    'Creating it',
    () => saveProduct(session.client, wanted, !flags.draft),
    () => `Created ${c.accent(clean(wanted.name))} ${c.dim(`${money(wanted.price, user.currency)}${PER[wanted.billing] ?? ''}`)}`
  );
  gap();
  if (flags.draft) info('Saved as a draft. Publish it in the dashboard when it is ready.');
  else await share(session, user, { id: saved._id, name: clean(saved.name), slug: saved.slug, published: true, price: '' });
  text(`${c.dim('Add files, a page and pictures:')} ${c.accent(`${dashboardUrl(session.apiUrl)}/products`)}`);
  gap();
  outro('Ready to sell.');
  return 0;
}

// ---------------------------------------------------------------------------
// link
// ---------------------------------------------------------------------------

/** The public page of a product, on the seller's own address when they have one. */
export function productUrl(item: Pick<Item, 'id' | 'slug'>, subdomain: string | undefined, apiUrl: string): string {
  const tail = encodeURIComponent((item.slug || '').trim() || item.id);
  return subdomain && /^[a-z0-9-]+$/i.test(subdomain) && apiUrl === DEFAULT_API_URL
    ? `https://${subdomain.toLowerCase()}.pocketsflow.com/${tail}`
    : `${dashboardUrl(apiUrl)}/${tail}`;
}

function copy(value: string): boolean {
  if (!process.stdout.isTTY || process.env.CI) return false;
  const tools: Array<[string, string[]]> =
    process.platform === 'darwin'
      ? [['pbcopy', []]]
      : process.platform === 'win32'
        ? [['clip', []]]
        : process.env.WAYLAND_DISPLAY
          ? [['wl-copy', []]]
          : process.env.DISPLAY
            ? [['xclip', ['-selection', 'clipboard']]]
            : [];
  return tools.some(([cmd, args]) => {
    const result = spawnSync(cmd, args, { input: value, stdio: ['pipe', 'ignore', 'ignore'], timeout: 2000 });
    return !result.error && result.status === 0;
  });
}

/** The link buyers open: the product's page, or a test checkout in test mode. */
async function linkFor(session: Session, user: User, item: Item): Promise<string> {
  if (session.mode === 'live') return productUrl(item, user.subdomain, session.apiUrl);
  return (await session.client.checkout.create({ productId: item.id })).url;
}

async function share(session: Session, user: User, item: Item): Promise<void> {
  const url = await linkFor(session, user, item);
  step(session.mode === 'live' ? 'Share this link' : 'Test checkout', copy(url) ? 'copied' : undefined);
  text(c.accent(url));
  if (session.mode === 'test') info('Pay with 4242 4242 4242 4242, any future date, any CVC. No card is charged.');
  gap();
}

export async function link(flags: Flags, id?: string): Promise<number> {
  const session = openSession(flags);
  const wanted = id ?? str(flags.product);
  const read = () => Promise.all([session.client.users.me(), catalog(session.client)]);
  const pick = (items: Item[]) => {
    const item = items.find((one) => one.id === wanted || one.slug === wanted);
    if (!item) throw new Error(`No product ${clean(wanted)} in ${session.mode} mode.`);
    return item;
  };
  if (flags.json) {
    if (!wanted) throw new Error('With --json, pass a product id: npx pocketsflow link <id> --json');
    const [user, found] = await read();
    const item = pick(toItems(found, user.currency));
    return json({ id: item.id, name: item.name, url: await linkFor(session, user, item) });
  }
  intro('pocketsflow link', label(session));
  const [user, found] = await spin('Reading your products', read, () => '');
  const items = toItems(found, user.currency);
  if (!items.length) {
    info('No products yet. Create one: npx pocketsflow products create');
    outro('Done.');
    return 0;
  }
  const choices: Choice<Item>[] = items.map((item) => ({ label: item.name, value: item, hint: item.published ? item.price : `${item.price} · draft` }));
  const item = wanted ? pick(items) : await select('Which product?', choices, { hints: 'all' });
  if (!item.published) warn('This one is a draft: buyers cannot open it until you publish it.');
  await share(session, user, item);
  outro('Ready to share.');
  return 0;
}

// ---------------------------------------------------------------------------
// open
// ---------------------------------------------------------------------------

const PAGES: Record<string, string> = {
  home: '/',
  orders: '/orders/one-time',
  subscriptions: '/orders/subscriptions',
  products: '/products',
  customers: '/customers',
  analytics: '/analytics/advanced',
  payouts: '/payouts',
  keys: '/developers/api-keys',
  webhooks: '/developers/webhooks',
};

export function open(flags: Flags, page = 'home'): number {
  const config = readConfig();
  const saved = config[config.mode ?? 'live'];
  const url =
    page === 'docs'
      ? 'https://docs.pocketsflow.com/developers/cli'
      : PAGES[page] && `${dashboardUrl(str(flags['api-url']) ?? saved?.apiUrl ?? DEFAULT_API_URL)}${PAGES[page]}`;
  if (!url) {
    fail(`Unknown page "${clean(page)}". Pick one of: ${[...Object.keys(PAGES), 'docs'].join(', ')}`);
    return 1;
  }
  openBrowser(url);
  ok('Opened', url);
  return 0;
}

