/**
 * What the new app sells: asked in `create`, or read from flags. It becomes
 * the app's pocketsflow.json, which its pages and its setup script read.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { type Flags, str } from './config';
import { money } from './store';
import { ask, clean, select } from './ui';

export type SellType = 'subscription' | 'credits' | 'one-time' | 'license';

interface Base {
  key: string;
  name: string;
  features?: string[];
  ids: { test: Record<string, string>; live: Record<string, string> };
}
export type CatalogProduct =
  | (Base & { type: 'subscription'; price: { monthly?: number; yearly?: number }; trialDays?: number })
  | (Base & { type: 'credits'; price: number; credits: number })
  | (Base & { type: 'one-time'; price: number })
  | (Base & { type: 'license'; price: number; devices: number });

export interface Catalog {
  name: string;
  tagline: string;
  currency: string;
  products: CatalogProduct[];
}

export const SELLS: Record<SellType, { label: string; hint: string; another: string }> = {
  subscription: { label: 'Subscriptions', hint: 'people pay every month or year', another: 'Another plan' },
  credits: { label: 'Credits', hint: 'packs people buy and use up, great for AI apps', another: 'A pack of credits' },
  'one-time': { label: 'One-time products', hint: 'pay once, keep it', another: 'A one-time product' },
  license: { label: 'License keys', hint: 'desktop apps, CLIs, plugins', another: 'A license key' },
};
const TYPES = Object.keys(SELLS) as SellType[];

export const TAGLINE = 'The faster way to get it done.';

const isPrice = (value: string) => /^\d{1,6}(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;
const isCount = (value: string, max: number) => /^\d+$/.test(value.trim()) && Number(value) > 0 && Number(value) <= max;
const priceProblem = (value: string) => (isPrice(value) ? null : 'A price like 19 or 9.99');
const nameProblem = (value: string) => (!value.trim() ? 'Give it a name' : value.trim().length > 80 ? 'Keep it under 80 letters' : null);

/** An id from pocketsflow.json that fits a test event: a plan for a subscription, something bought once for an order. */
export function idInCatalog(dir: string, plan: boolean, live: boolean): string | undefined {
  let products: CatalogProduct[];
  try {
    products = (JSON.parse(fs.readFileSync(path.join(dir, 'pocketsflow.json'), 'utf8')) as Catalog).products;
  } catch {
    return undefined;
  }
  if (!Array.isArray(products)) return undefined;
  const fits = products.filter((product) => (product.type === 'subscription') === plan);
  // An app that only sells plans still gets an id it knows.
  return [...fits, ...products].flatMap((product) => Object.values(product.ids?.[live ? 'live' : 'test'] ?? {}))[0];
}

/** "my-app" → "My App": the name on the pages. */
export const displayName = (folder: string): string =>
  folder.split(/[-_.\s]+/).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(' ') || 'My App';

/** The product's id in the app's addresses: /checkout/<key>. */
export function keyFor(name: string, taken: string[]): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}-${i}`;
  return key;
}

const yearlyFor = (monthly: number) => String(Math.round(monthly * 10 * 100) / 100);
const listOf = (value: string) => value.split(',').map((part) => part.trim()).filter(Boolean).slice(0, 8);
const ids = () => ({ test: {}, live: {} });

const DEFAULTS: Record<SellType, { name: string; price: string }> = {
  subscription: { name: 'Pro', price: '19' },
  credits: { name: '500 credits', price: '9' },
  'one-time': { name: 'Lifetime access', price: '49' },
  license: { name: 'Desktop license', price: '49' },
};

function count(flags: Flags, name: string, fallback: number, max: number): number {
  const value = str(flags[name]);
  if (value === undefined) return fallback;
  if (!isCount(value, max)) throw new Error(`--${name} is a whole number, up to ${max.toLocaleString('en-US')}.`);
  return Number(value);
}

/** One product from flags: what is missing takes the default. */
export function productFromFlags(flags: Flags, type: SellType): CatalogProduct {
  const price = str(flags.price) ?? DEFAULTS[type].price;
  if (!isPrice(price)) throw new Error(`"${clean(price)}" is not a price. Write it like 19 or 9.99.`);
  const credits = count(flags, 'credits', 500, 10_000_000);
  const name = str(flags.name) ?? (type === 'credits' ? `${credits.toLocaleString('en-US')} credits` : DEFAULTS[type].name);
  const problem = nameProblem(name);
  if (problem) throw new Error(`--name: ${problem}`);
  const features = str(flags.features);
  const base = { key: keyFor(name, []), name: name.trim(), ...(features ? { features: listOf(features) } : {}), ids: ids() };

  if (type === 'credits') return { ...base, type, price: Number(price), credits };
  if (type === 'license') return { ...base, type, price: Number(price), devices: count(flags, 'devices', 3, 10_000) };
  if (type === 'one-time') return { ...base, type, price: Number(price) };

  const billing = str(flags.billing) ?? 'both';
  if (!['monthly', 'yearly', 'both'].includes(billing)) throw new Error('--billing is monthly, yearly or both.');
  const yearly = str(flags.yearly) ?? (billing === 'yearly' ? price : yearlyFor(Number(price)));
  if (!isPrice(yearly)) throw new Error(`"${clean(yearly)}" is not a price. Write it like 190.`);
  const trialDays = str(flags.trial) ? count(flags, 'trial', 0, 365) : 0;
  return {
    ...base,
    type,
    price: { ...(billing !== 'yearly' ? { monthly: Number(price) } : {}), ...(billing !== 'monthly' ? { yearly: Number(yearly) } : {}) },
    ...(trialDays ? { trialDays } : {}),
  };
}

/** `--products '[{"type":"subscription","name":"Pro","price":{"monthly":19}}]'`: several at once, for scripts and agents. */
export function productsFromJson(value: string): CatalogProduct[] {
  let list: unknown;
  try {
    list = JSON.parse(value);
  } catch {
    throw new Error('--products is not valid JSON.');
  }
  if (!Array.isArray(list) || !list.length || list.length > 20) throw new Error('--products is a list of 1 to 20 products.');
  const taken: string[] = [];
  return list.map((raw, index): CatalogProduct => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const where = `Product ${index + 1}`;
    const type = item.type as SellType;
    if (!TYPES.includes(type)) throw new Error(`${where}: "type" is one of ${TYPES.join(', ')}.`);
    const amount = (v: unknown, field: string) => {
      if (typeof v !== 'number' || !isPrice(String(v))) throw new Error(`${where}: "${field}" is a price like 19 or 9.99.`);
      return v;
    };
    const whole = (v: unknown, field: string, max: number) => {
      if (typeof v !== 'number' || !isCount(String(v), max)) throw new Error(`${where}: "${field}" is a whole number.`);
      return v;
    };
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const problem = nameProblem(name);
    if (problem) throw new Error(`${where}: "name": ${problem}.`);
    const key = keyFor(name, taken);
    taken.push(key);
    const features = Array.isArray(item.features) ? item.features.filter((f): f is string => typeof f === 'string').slice(0, 8) : undefined;
    const base = { key, name, ...(features?.length ? { features } : {}), ids: ids() };
    if (type === 'credits') return { ...base, type, price: amount(item.price, 'price'), credits: whole(item.credits, 'credits', 10_000_000) };
    if (type === 'license') return { ...base, type, price: amount(item.price, 'price'), devices: whole(item.devices ?? 3, 'devices', 10_000) };
    if (type === 'one-time') return { ...base, type, price: amount(item.price, 'price') };
    const price = (item.price ?? {}) as Record<string, unknown>;
    if (price.monthly === undefined && price.yearly === undefined) throw new Error(`${where}: "price" is { "monthly": 19, "yearly": 190 }, one or both.`);
    return {
      ...base,
      type,
      price: {
        ...(price.monthly !== undefined ? { monthly: amount(price.monthly, 'price.monthly') } : {}),
        ...(price.yearly !== undefined ? { yearly: amount(price.yearly, 'price.yearly') } : {}),
      },
      ...(item.trialDays ? { trialDays: whole(item.trialDays, 'trialDays', 365) } : {}),
    };
  });
}

export function sellType(flags: Flags): SellType | undefined {
  const value = str(flags.sell);
  if (value === undefined) return undefined;
  if (!TYPES.includes(value as SellType)) throw new Error(`--sell is one of: ${TYPES.join(', ')}.`);
  return value as SellType;
}

async function askProduct(type: SellType, taken: string[]): Promise<CatalogProduct> {
  const named = (name: string) => ({ key: keyFor(name, taken), name, ids: ids() });
  const price = async (question: string, fallback: string) => Number(await ask(question, { default: fallback, validate: priceProblem }));

  if (type === 'credits') {
    const credits = Number(await ask('How many credits are in the pack?', { default: '500', validate: (v) => (isCount(v, 10_000_000) ? null : 'A whole number, like 500') }));
    const name = await ask('Name the pack', { default: `${credits.toLocaleString('en-US')} credits`, validate: nameProblem });
    return { ...named(name), type, price: await price('Its price', DEFAULTS.credits.price), credits };
  }
  if (type === 'license') {
    const name = await ask('What is the license for?', { default: DEFAULTS.license.name, validate: nameProblem });
    const amount = await price('Its price', DEFAULTS.license.price);
    const devices = Number(await ask('How many devices per key?', { default: '3', validate: (v) => (isCount(v, 10_000) ? null : 'A whole number, like 3') }));
    return { ...named(name), type, price: amount, devices };
  }
  if (type === 'one-time') {
    const name = await ask('Name the product', { default: DEFAULTS['one-time'].name, validate: nameProblem });
    return { ...named(name), type, price: await price('Its price', DEFAULTS['one-time'].price) };
  }

  const name = await ask('Name the plan', { default: taken.includes('pro') ? 'Team' : 'Pro', validate: nameProblem });
  const billing = await select<'both' | 'monthly' | 'yearly'>('How often do people pay?', [
    { label: 'Monthly or yearly', value: 'both', hint: 'they choose' },
    { label: 'Every month', value: 'monthly' },
    { label: 'Every year', value: 'yearly' },
  ]);
  const monthly = billing === 'yearly' ? undefined : await price('Price per month', DEFAULTS.subscription.price);
  const yearly =
    billing === 'monthly'
      ? undefined
      : await price('Price per year', monthly ? yearlyFor(monthly) : '190');
  const trialDays = await select<number>('Start with a free trial?', [
    { label: 'No trial', value: 0 },
    { label: '7 days', value: 7 },
    { label: '14 days', value: 14 },
    { label: '30 days', value: 30 },
  ]);
  const features = listOf(await ask("What's included?", { default: 'Everything in Free, No limits, Priority support' }));
  return {
    ...named(name),
    type,
    price: { ...(monthly ? { monthly } : {}), ...(yearly ? { yearly } : {}) },
    ...(trialDays ? { trialDays } : {}),
    features,
  };
}

/** The questions, until they say that is all. */
export async function askProducts(first?: SellType): Promise<CatalogProduct[]> {
  const choices = (label: 'label' | 'another') => TYPES.map((value) => ({ label: SELLS[value][label], value, hint: SELLS[value].hint }));
  const products: CatalogProduct[] = [];
  let type: SellType | 'done' = first ?? (await select<SellType>('What will it sell?', choices('label')));
  while (type !== 'done') {
    products.push(await askProduct(type, products.map((p) => p.key)));
    type =
      products.length === 20
        ? 'done'
        : await select<SellType | 'done'>('Sell anything else?', [{ label: "No, that's all", value: 'done' }, ...choices('another')]);
  }
  return products;
}

/** "$19 a month or $190 a year": what one product costs. */
export function describe(product: CatalogProduct, currency: string): string {
  const cost = (amount: number) => money(amount, currency).replace(/\.00$/, '');
  if (product.type === 'subscription') {
    const { monthly, yearly } = product.price;
    const parts = [monthly && `${cost(monthly)} a month`, yearly && `${cost(yearly)} a year`].filter(Boolean);
    return `${parts.join(' or ')}${product.trialDays ? `, ${product.trialDays} days free` : ''}`;
  }
  return cost(product.price);
}
