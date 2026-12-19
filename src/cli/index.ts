#!/usr/bin/env node
/**
 * The Pocketsflow CLI.
 *
 *   npx pocketsflow init             set up payments in this app
 *   npx pocketsflow trigger [event]  send a signed test event to the app
 *   npx pocketsflow webhook <url>    register the deployed app's webhook
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pocketsflow } from '../client';
import { PocketsflowError } from '../types';
import { browserSignInAvailable, signInWithBrowser } from './auth';
import {
  ENDPOINT_EVENTS,
  TRIGGER_EVENTS,
  type TriggerEvent,
  localWebhookSecret,
  sendTestEvent,
  testEventBody,
} from './events';
import {
  CHECKOUT_PATH,
  FRAMEWORK_LABEL,
  type Project,
  WEBHOOK_PATH,
  addToGitignore,
  detectProject,
  installCommand,
  installSdk,
  isGitIgnored,
  loadEnv,
  readPackageJson,
  upsertEnv,
} from './project';
import { generate } from './templates';
import { setup } from './setup';
import { connect } from './connect';
import {
  Cancelled,
  type Choice,
  ask,
  c,
  fail,
  info,
  interactive,
  log,
  maskKey,
  ok,
  select,
  step,
  warn,
} from './ui';

type Flags = Record<string, string | boolean>;

const DEFAULT_API_URL = 'https://api.pocketsflow.com';
const KEY_PATTERN = /^pk_(test|live)_[A-Za-z0-9]+$/;
/** Flags that never take a value, so `--yes order.completed` keeps the event. */
const BOOLEAN_FLAGS = new Set(['yes', 'live', 'force', 'help', 'version', 'install', 'agent', 'dry-run', 'json', 'alongside']);

function parseArgs(argv: string[]): { command: string; positional: string[]; flags: Flags } {
  const positional: string[] = [];
  const flags: Flags = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h') flags.help = true;
    else if (arg === '-v') flags.version = true;
    else if (arg === '-y') flags.yes = true;
    else if (arg.startsWith('--')) {
      const [name, inline] = arg.slice(2).split(/=(.*)/s, 2);
      if (name.startsWith('no-')) flags[name.slice(3)] = false;
      else if (inline !== undefined) flags[name] = inline;
      else if (BOOLEAN_FLAGS.has(name)) flags[name] = true;
      else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('-')) flags[name] = argv[++i];
      else flags[name] = true;
    } else positional.push(arg);
  }
  return { command: positional.shift() ?? '', positional, flags };
}

const str = (value: string | boolean | undefined): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

function version(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;
  } catch {
    return 'unknown';
  }
}

function apiUrlFrom(flags: Flags, env: Record<string, string>): string {
  return (str(flags['api-url']) ?? env.POCKETSFLOW_API_URL ?? DEFAULT_API_URL).replace(/\/$/, '');
}

/** The dashboard that goes with an API host (api.x → app.x). */
function dashboardUrl(apiUrl: string): string {
  try {
    const url = new URL(apiUrl);
    if (url.hostname.startsWith('api.')) return `https://app.${url.hostname.slice(4)}`;
  } catch {
    // fall through
  }
  return 'https://app.pocketsflow.com';
}

const HELP = `
  ${c.bold('pocketsflow')} ${c.dim('· Pocketsflow CLI')}

  ${c.bold('Usage')}
    npx pocketsflow setup             Offline agent setup, no key or account
    npx pocketsflow init --agent      Alias for setup
    npx pocketsflow connect --product <id>   Developer sign-in for an existing test product
    npx pocketsflow init              Interactive account and product wizard
    npx pocketsflow trigger [event]   Send a signed test event to your webhook route
    npx pocketsflow webhook <url>     Register your deployed app's webhook

  ${c.bold('setup options')}
    --model <once|subscription|credits>     Default: once
    --credits <count>     Whole credits per purchase (default: 500 for credits)
    --name <name>         Display name (default: Pro or Credit pack)
    --price <amount>      Preview only, USD (monthly for subscriptions)
    --dry-run             Inspect and simulate without writing
    --json                Structured report for coding agents
    --alongside           Allow separate routes beside another payment dependency

  ${c.bold('init options')}
    --key <pk_…>          Use this API key instead of signing in
    --live                Get a live key (default: a test key)
    --product <id>        Use this product or subscription plan
    --name <name>         Name of the product to create
    --price <amount>      Its price
    --billing <once|monthly|yearly>
    --url <https://…>     Your deployed app: registers the webhook there
    --no-install          Don't install the pocketsflow package
    --force               Overwrite route files that already exist
    -y, --yes             No questions: take the defaults

  ${c.bold('trigger options')}
    event                 ${TRIGGER_EVENTS.join(', ')}
    --port <3000>         Where your dev server listens
    --url <url>           Full webhook URL (instead of --port)
    --ref <id>            clientReferenceId on the event (your user id)

  Docs: https://docs.pocketsflow.com/developers/cli
`;

async function main(): Promise<number> {
  const { command, positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.version) {
    log(version());
    return 0;
  }
  if (flags.help || !command || command === 'help') {
    log(HELP);
    return command || flags.help ? 0 : 1;
  }
  switch (command) {
    case 'setup':
      return setup(flags, positional);
    case 'connect':
      return connect(flags, positional);
    case 'init':
      if (['agent', 'json', 'dry-run', 'model', 'credits', 'alongside'].some(key => key in flags) ||
          (!interactive() && Object.keys(flags).length === 0)) {
        return setup(flags, positional);
      }
      return init(flags);
    case 'trigger':
      return trigger(positional[0], flags);
    case 'webhook':
    case 'webhooks':
      return webhook(positional[0] ?? str(flags.url), flags);
    default:
      fail(`Unknown command "${command}".`);
      log(HELP);
      return 1;
  }
}

function requireProject(): Project | null {
  const project = detectProject(process.cwd());
  if (!project) {
    fail("No package.json here. Run this in your app's folder.");
    return null;
  }
  return project;
}

// ---------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------

async function init(flags: Flags): Promise<number> {
  log();
  log(`  ${c.bold('Pocketsflow')} ${c.dim('· set up payments in this app')}`);
  log();

  const project = requireProject();
  if (!project) return 1;
  const auto = !!flags.yes || !interactive();
  ok(
    `${FRAMEWORK_LABEL[project.framework]} ${c.dim('·')} ${project.typescript ? 'TypeScript' : 'JavaScript'} ${c.dim('·')} ${project.packageManager}`
  );

  const env = loadEnv(project);
  const apiUrl = apiUrlFrom(flags, env);
  const app = dashboardUrl(apiUrl);
  const wantMode: 'test' | 'live' = flags.live ? 'live' : 'test';

  // 1. Account -------------------------------------------------------------
  step('Connect your account');
  let apiKey = str(flags.key);
  if (apiKey && !KEY_PATTERN.test(apiKey)) {
    fail('That is not a Pocketsflow API key (pk_test_… or pk_live_…).');
    return 1;
  }
  const saved = env.POCKETSFLOW_API_KEY;
  if (!apiKey && saved && KEY_PATTERN.test(saved) && (!flags.live || saved.startsWith('pk_live_'))) {
    const reuse = auto || (await select(`Use the key already in ${project.envFile}?`, [
      { label: `Yes, ${maskKey(saved)}`, value: true },
      { label: 'No, get a new one', value: false },
    ]));
    if (reuse) apiKey = saved;
  }
  if (!apiKey) {
    if (!interactive()) {
      fail('No API key. Pass --key pk_test_… or set POCKETSFLOW_API_KEY.');
      return 1;
    }
    const browser = await browserSignInAvailable(apiUrl);
    const how = browser
      ? await select('How do you want to connect?', [
          { label: 'Sign in with the browser', value: 'browser', hint: 'recommended' },
          { label: 'Paste an API key', value: 'paste' },
        ])
      : 'paste';
    if (how === 'browser') {
      const result = await signInWithBrowser({
        apiUrl,
        mode: wantMode,
        onOpen: (url) => {
          info('Opening your browser to sign in. If it does not open, use this link:');
          log(`    ${c.cyan(url)}`);
          info('Waiting for you to allow access…');
        },
      });
      apiKey = result.apiKey;
      ok('Signed in', `new ${result.mode} key ${maskKey(apiKey)}`);
    } else {
      info(`Create a ${wantMode} key at ${app}/developers/api-keys/add`);
      apiKey = await ask('API key', {
        secret: true,
        validate: (value) => (KEY_PATTERN.test(value) ? null : 'Paste a key that starts with pk_test_ or pk_live_'),
      });
    }
  }
  const client = new Pocketsflow({ apiKey, baseUrl: apiUrl });
  const testKey = apiKey.startsWith('pk_test_');
  try {
    const me = await client.users.me();
    ok(me.email || 'Connected', testKey ? 'test mode' : 'live mode');
  } catch (error) {
    fail(`That key did not work: ${messageOf(error)}`);
    return 1;
  }

  // 2. Product -------------------------------------------------------------
  step('What buyers pay for');
  const product = await pickProduct(client, flags, auto);
  if (!product) return 1;

  // 3. Files ---------------------------------------------------------------
  step('Add it to your app');
  const generated = generate(project);
  for (const file of generated.files) {
    const target = path.join(project.dir, file.path);
    if (fs.existsSync(target) && !flags.force) {
      info(`kept ${file.path} (already there; --force replaces it)`);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content);
    ok(file.path);
  }
  if (project.hasSdk) ok('pocketsflow package', 'already installed');
  else if (flags.install === false) info(`skipped: ${installCommand(project.packageManager).join(' ')}`);
  else {
    const problem = installSdk(project);
    if (problem) {
      warn(`Could not install the package. Run: ${installCommand(project.packageManager).join(' ')}`);
      info(problem);
    } else ok(installCommand(project.packageManager).join(' '));
  }

  // 4. Webhook -------------------------------------------------------------
  step('Webhook');
  let secret = env.POCKETSFLOW_WEBHOOK_SECRET;
  let deployedUrl = str(flags.url);
  if (!deployedUrl && !auto) {
    const where = await select('Where should Pocketsflow send payment events?', [
      { label: secret ? 'Keep my current webhook secret' : 'Local for now', value: 'local', hint: secret ? undefined : 'test events from this terminal' },
      { label: 'My deployed app', value: 'deployed', hint: 'https://…' },
    ]);
    if (where === 'deployed') {
      deployedUrl = await ask("Your app's URL", {
        validate: (value) => (/^https:\/\/[^/\s]+/.test(value) ? null : 'Use the public https:// address of your app'),
      });
    }
  }
  if (deployedUrl) {
    const registered = await registerEndpoint(client, deployedUrl);
    if (!registered) return 1;
    secret = registered;
  } else if (secret) {
    ok(`Kept the webhook secret in ${project.envFile}`);
  } else {
    secret = localWebhookSecret();
    ok('Local webhook secret', `register your deployed URL later: npx pocketsflow webhook https://…`);
  }

  upsertEnv(
    path.join(project.dir, project.envFile),
    {
      POCKETSFLOW_API_KEY: apiKey,
      POCKETSFLOW_WEBHOOK_SECRET: secret,
      POCKETSFLOW_PRODUCT_ID: product.id,
    },
    'Pocketsflow (npx pocketsflow init)'
  );
  ok(project.envFile, 'POCKETSFLOW_API_KEY, _WEBHOOK_SECRET, _PRODUCT_ID');
  if (fs.existsSync(path.join(project.dir, '.git')) || fs.existsSync(path.join(project.dir, '.gitignore'))) {
    if (!isGitIgnored(project.dir, project.envFile)) {
      addToGitignore(project.dir, project.envFile);
      ok('.gitignore', `added ${project.envFile} so the key stays out of git`);
    }
  }

  // 5. Try it --------------------------------------------------------------
  step('Try it');
  const local = `http://localhost:${project.devPort}`;
  try {
    const session = await client.checkout.create({
      productId: product.id,
      successUrl: `${local}/?paid=1`,
      cancelUrl: `${local}/`,
    });
    ok(`${testKey ? 'Test checkout' : 'Checkout'} works`, session.url);
  } catch (error) {
    warn(`The checkout did not open: ${messageOf(error)}`);
    if (/payout/i.test(messageOf(error))) info(`Connect payouts once: ${app}/payouts`);
  }
  if (generated.files.length) {
    const sent = await trySendLocal(`${local}${WEBHOOK_PATH}`, secret, product.id);
    if (sent && sent.status >= 200 && sent.status < 300)
      ok(`Test event order.completed → ${WEBHOOK_PATH}`, `HTTP ${sent.status}`);
    else if (sent) {
      warn(`The app on ${local} answered the test event with HTTP ${sent.status}.`);
      info(
        sent.status === 404
          ? `It has no ${WEBHOOK_PATH} route: is it this app? Restart ${project.devCommand} here, then npx pocketsflow trigger`
          : `Restart ${project.devCommand} so it loads the new ${project.envFile}, then npx pocketsflow trigger`
      );
    }
  }

  for (const line of generated.wiring ?? []) log(`  ${line}`);

  log();
  log(`  ${c.bold('Done.')} Take a ${testKey ? 'test ' : ''}payment:`);
  log(`    1. ${c.cyan(project.devCommand)}`);
  log(`    2. Open ${c.cyan(`${local}${CHECKOUT_PATH}`)}`);
  if (testKey) log(`    3. Pay with ${c.cyan('4242 4242 4242 4242')}, any future date, any CVC`);
  log();
  info(`Webhook without paying: npx pocketsflow trigger (while ${project.devCommand} runs)`);
  info(`Deploying: add the 3 POCKETSFLOW_ variables to your host, then npx pocketsflow webhook https://your-app.com`);
  log();
  return 0;
}

interface PickedProduct {
  id: string;
  label: string;
}

const money = (price: number) => (Number.isInteger(price) ? `$${price}` : `$${price.toFixed(2)}`);
const per: Record<string, string> = { weekly: '/week', monthly: '/month', yearly: '/year' };

async function pickProduct(client: Pocketsflow, flags: Flags, auto: boolean): Promise<PickedProduct | null> {
  const wanted = str(flags.product);
  if (wanted) {
    try {
      const product = await client.products.get(wanted);
      ok(`${product.name}`, `${money(product.price)} · ${wanted}`);
      return { id: wanted, label: product.name };
    } catch {
      try {
        const offer = await client.subscriptionOffers.get(wanted);
        ok(`${offer.name}`, `${money(offer.price)}${per[offer.frequency] ?? ''} · ${wanted}`);
        return { id: wanted, label: offer.name };
      } catch (error) {
        fail(`No product or plan ${wanted} for this key: ${messageOf(error)}`);
        return null;
      }
    }
  }

  const choices: Choice<PickedProduct | null>[] = [{ label: 'Create a new product', value: null }];
  if (!auto && !str(flags.name)) {
    const [products, offers] = await Promise.all([
      client.products.list().catch(() => []),
      client.subscriptionOffers.list().catch(() => []),
    ]);
    for (const p of Array.isArray(products) ? products.slice(0, 8) : [])
      choices.push({ label: p.name, value: { id: p._id, label: p.name }, hint: `${money(p.price)} one-time` });
    for (const o of Array.isArray(offers) ? offers.slice(0, 8) : [])
      choices.push({ label: o.name, value: { id: o._id, label: o.name }, hint: `${money(o.price)}${per[o.frequency] ?? ''}` });
  }
  const existing = choices.length > 1 ? await select('Which product?', choices) : null;
  if (existing) return existing;

  const name = str(flags.name) ?? (auto ? 'Pro' : await ask('Product name', { default: 'Pro', validate: (v) => (v.trim() ? null : 'Give it a name') }));
  const priceText =
    str(flags.price) ??
    (auto ? '19' : await ask('Price in USD', { default: '19', validate: (v) => (validPrice(v) ? null : 'A price like 19 or 9.99') }));
  if (!validPrice(priceText)) {
    fail(`"${priceText}" is not a price.`);
    return null;
  }
  const price = Number(priceText);
  const billingFlag = str(flags.billing);
  const billing: 'once' | 'monthly' | 'yearly' =
    billingFlag === 'monthly' || billingFlag === 'yearly' || billingFlag === 'once'
      ? billingFlag
      : auto
        ? 'once'
        : await select<'once' | 'monthly' | 'yearly'>('Billing', [
            { label: 'One-time payment', value: 'once' },
            { label: 'Monthly subscription', value: 'monthly' },
            { label: 'Yearly subscription', value: 'yearly' },
          ]);
  try {
    if (billing === 'once') {
      const product = await client.products.create({ name, price, published: true });
      ok(`Created "${name}"`, `${money(price)} one-time · ${product._id}`);
      return { id: product._id, label: name };
    }
    const offer = await client.subscriptionOffers.create({ name, price, frequency: billing, published: true });
    ok(`Created "${name}"`, `${money(price)}${per[billing]} · ${offer._id}`);
    return { id: offer._id, label: name };
  } catch (error) {
    fail(`Could not create the product: ${messageOf(error)}`);
    return null;
  }
}

const validPrice = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim()) && Number(value) > 0;

/** Creates the endpoint, sends Pocketsflow's own test event to it. Returns its secret. */
async function registerEndpoint(client: Pocketsflow, appUrl: string): Promise<string | null> {
  const url = appUrl.replace(/\/+$/, '').endsWith(WEBHOOK_PATH)
    ? appUrl.replace(/\/+$/, '')
    : `${appUrl.replace(/\/+$/, '')}${WEBHOOK_PATH}`;
  let hook;
  try {
    hook = await client.webhooks.create({ url, events: ENDPOINT_EVENTS, description: 'npx pocketsflow init' });
  } catch (error) {
    fail(`Could not register ${url}: ${messageOf(error)}`);
    return null;
  }
  ok('Webhook registered', url);
  try {
    const test = await client.webhooks.test(hook.id);
    if (test.delivered) ok('Pocketsflow sent a test event', `HTTP ${test.status ?? 200}`);
    else
      warn(
        `Test event not delivered${test.status ? ` (HTTP ${test.status})` : ''}${test.error ? `: ${test.error}` : ''}. Deploy the webhook route and set POCKETSFLOW_WEBHOOK_SECRET on your host.`
      );
  } catch (error) {
    warn(`Could not send a test event: ${messageOf(error)}`);
  }
  return hook.secret;
}

/** Sends a signed test event if the dev server is up. Quiet when it isn't. */
async function trySendLocal(url: string, secret: string, productId: string) {
  try {
    return await sendTestEvent(url, secret, testEventBody('order.completed', { productId }));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// trigger
// ---------------------------------------------------------------------------

async function trigger(eventArg: string | undefined, flags: Flags): Promise<number> {
  const project = requireProject();
  if (!project) return 1;
  const env = loadEnv(project);
  const type = (eventArg ?? 'order.completed') as TriggerEvent;
  if (!TRIGGER_EVENTS.includes(type)) {
    fail(`Unknown event "${eventArg}". Pick one of: ${TRIGGER_EVENTS.join(', ')}`);
    return 1;
  }
  const secret = env.POCKETSFLOW_WEBHOOK_SECRET;
  if (!secret) {
    fail(`No POCKETSFLOW_WEBHOOK_SECRET in ${project.envFile}. Run npx pocketsflow init first.`);
    return 1;
  }
  const port = str(flags.port) ?? String(project.devPort);
  const url = str(flags.url) ?? `http://localhost:${port}${WEBHOOK_PATH}`;
  const event = testEventBody(type, { productId: env.POCKETSFLOW_PRODUCT_ID, ref: str(flags.ref) });
  try {
    const result = await sendTestEvent(url, secret, event);
    const good = result.status >= 200 && result.status < 300;
    (good ? ok : fail)(`${type} → ${url}`, `HTTP ${result.status}`);
    if (result.body) info(result.body);
    if (result.status === 400 && /signature/i.test(result.body))
      info(`Your server has another POCKETSFLOW_WEBHOOK_SECRET: restart it after changing ${project.envFile}.`);
    if (result.status === 404) info(`No route at ${WEBHOOK_PATH}. Run npx pocketsflow init, or pass --url.`);
    return good ? 0 : 1;
  } catch (error) {
    fail(`Could not reach ${url}: ${messageOf(error)}`);
    info(`Start your app first (${project.devCommand}), or pass --port / --url.`);
    return 1;
  }
}

// ---------------------------------------------------------------------------
// webhook
// ---------------------------------------------------------------------------

async function webhook(appUrl: string | undefined, flags: Flags): Promise<number> {
  const project = requireProject();
  if (!project) return 1;
  if (!appUrl || !/^https:\/\/[^/\s]+/.test(appUrl)) {
    fail('Usage: npx pocketsflow webhook https://your-app.com');
    return 1;
  }
  const env = loadEnv(project);
  const apiKey = str(flags.key) ?? env.POCKETSFLOW_API_KEY;
  if (!apiKey || !KEY_PATTERN.test(apiKey)) {
    fail(`No POCKETSFLOW_API_KEY in ${project.envFile}. Run npx pocketsflow init first.`);
    return 1;
  }
  const client = new Pocketsflow({ apiKey, baseUrl: apiUrlFrom(flags, env) });
  log();
  const secret = await registerEndpoint(client, appUrl);
  if (!secret) return 1;
  upsertEnv(path.join(project.dir, project.envFile), { POCKETSFLOW_WEBHOOK_SECRET: secret }, 'Pocketsflow');
  ok(project.envFile, 'POCKETSFLOW_WEBHOOK_SECRET updated');
  log();
  info('Copy POCKETSFLOW_WEBHOOK_SECRET from the local configuration to your host’s secret manager, then redeploy.');
  log();
  return 0;
}

function messageOf(error: unknown): string {
  if (error instanceof PocketsflowError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

// Exported for tests.
export { parseArgs, dashboardUrl, readPackageJson, main };
export { detectProject, upsertEnv, readEnv, isGitIgnored } from './project';
export { generate } from './templates';
export { testEventBody, sendTestEvent } from './events';
export { signInWithBrowser } from './auth';
export { linkTestProduct } from './connect';

if (require.main === module) {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 18) {
    process.stderr.write('pocketsflow CLI needs Node.js 18 or newer.\n');
    process.exit(1);
  }
  main().then(
    (code) => process.exit(code),
    (error) => {
      if (error instanceof Cancelled) {
        log();
        info('Cancelled.');
        process.exit(130);
      }
      log();
      fail(messageOf(error));
      process.exit(1);
    }
  );
}
