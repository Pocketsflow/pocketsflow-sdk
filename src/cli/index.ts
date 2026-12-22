#!/usr/bin/env node
/**
 * The Pocketsflow CLI.
 *
 *   npx pocketsflow                  everything, in one menu
 *   npx pocketsflow create [folder]  a new app that already sells
 *   npx pocketsflow init             set up payments in this app
 *   npx pocketsflow listen           real events, delivered to localhost
 *   npx pocketsflow stats | orders | products | link   the everyday commands
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pocketsflow } from '../client';
import { PocketsflowError } from '../types';
import { getKey, login, logout, whoami } from './account';
import { type Flags, KEY_PATTERN, NotSignedIn, checkApiUrl, dashboardUrl, DEFAULT_API_URL, openSession, str } from './config';
import { idInCatalog } from './catalog';
import { create } from './create';
import {
  ENDPOINT_EVENTS,
  TRIGGER_EVENTS,
  type TriggerEvent,
  localWebhookSecret,
  sendTestEvent,
  testEventBody,
} from './events';
import { COMMANDS, help } from './help';
import { home } from './home';
import { flowy, topup } from './flowy';
import { listen } from './listen';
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
import { balance, catalog, customers, describeProduct, link, open, orders, products, saveProduct, stats, toItems } from './store';
import { generate } from './templates';
import { setup } from './setup';
import { connect } from './connect';
import {
  Cancelled,
  type Choice,
  ask,
  c,
  clean,
  endRail,
  fail,
  gap,
  info,
  interactive,
  intro,
  log,
  maskKey,
  note,
  ok,
  outro,
  select,
  showBanner,
  step,
  text,
  warn,
} from './ui';

/** Flags that never take a value, so `--yes order.completed` keeps the event. */
const BOOLEAN_FLAGS = new Set(['yes', 'live', 'test', 'draft', 'agents', 'git', 'force', 'help', 'version', 'install', 'agent', 'dry-run', 'json', 'alongside', 'quiet']);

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

function version(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;
  } catch {
    return 'unknown';
  }
}

function apiUrlFrom(flags: Flags, env: Record<string, string>): string {
  return checkApiUrl(str(flags['api-url']) ?? env.POCKETSFLOW_API_URL ?? DEFAULT_API_URL);
}

/** One command. `positional` and `flags` are what followed its name. */
async function run(command: string, positional: string[], flags: Flags): Promise<number> {
  switch (command) {
    case 'create':
    case 'new':
      return create(flags, positional[0], version());
    case 'login':
      return login(flags);
    case 'logout':
      return logout();
    case 'whoami':
      return whoami(flags);
    case 'stats':
      return stats(flags);
    case 'orders':
    case 'sales':
      return orders(flags);
    case 'products':
      return products(flags, positional[0]);
    case 'customers':
      return customers(flags);
    case 'balance':
      return balance(flags);
    case 'link':
      return link(flags, positional[0]);
    case 'open':
      return open(flags, positional[0]);
    case 'flowy':
    case 'ask':
      return flowy(flags, positional.join(' ') || undefined);
    case 'topup':
      return topup(flags);
    case 'listen':
      return listen(flags);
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
    default: {
      fail(`Unknown command "${clean(command)}".`);
      const near = COMMANDS.find((name) => name.startsWith(command.slice(0, 3)));
      info(near ? `Did you mean npx pocketsflow ${near}?` : 'See every command: npx pocketsflow help');
      return 1;
    }
  }
}

/** Commands that open with the wordmark: the ones you start from. */
const WITH_BANNER = new Set(['create', 'new', 'init', 'login', 'flowy']);

async function main(): Promise<number> {
  const { command, positional, flags } = parseArgs(process.argv.slice(2));
  if (flags.version) {
    log(version());
    return 0;
  }
  if (flags.help || command === 'help') {
    await showBanner(version());
    log(help(command === 'help' ? positional[0] : command));
    return 0;
  }
  if (!command) {
    if (!interactive()) {
      log(help());
      return 1;
    }
    await showBanner(version());
    return home(run);
  }
  if (WITH_BANNER.has(command) && !flags.json) await showBanner(version());
  return run(command, positional, flags);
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
  const project = requireProject();
  if (!project) return 1;
  const auto = !!flags.yes || !interactive();
  const found = `${FRAMEWORK_LABEL[project.framework]} · ${project.typescript ? 'TypeScript' : 'JavaScript'} · ${project.packageManager}`;
  if (interactive()) intro('pocketsflow init', found);
  else ok(found);

  const env = loadEnv(project);
  const apiUrl = apiUrlFrom(flags, env);
  const app = dashboardUrl(apiUrl);
  const wantMode: 'test' | 'live' = flags.live ? 'live' : 'test';

  // A question says what the step is about; without one, a title does.
  const title = (name: string) => (auto ? step(name) : gap());

  // 1. Account -------------------------------------------------------------
  title('Connect your account');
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
    // Each app gets its own key, so one can be switched off without the others.
    apiKey = await getKey(apiUrl, wantMode, 'How do you want to connect?');
    ok('Connected', `new ${wantMode} key ${maskKey(apiKey)}`);
  }
  const client = new Pocketsflow({ apiKey, baseUrl: apiUrl });
  const testKey = apiKey.startsWith('pk_test_');
  let currency = 'USD';
  try {
    const me = await client.users.me();
    currency = me.currency || currency;
    ok(clean(me.email) || 'Connected', testKey ? 'test mode' : 'live mode');
  } catch (error) {
    fail(`That key did not work: ${messageOf(error)}`);
    return 1;
  }

  gap();

  // 2. Product -------------------------------------------------------------
  title('What buyers pay for');
  const product = await pickProduct(client, flags, auto, currency);
  if (!product) return 1;

  gap();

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

  gap();

  // 4. Webhook -------------------------------------------------------------
  title('Webhook');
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

  gap();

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

  if (generated.wiring?.length) {
    gap();
    step('Finish by hand');
    for (const line of generated.wiring) text(line);
  }

  const next: Array<[string, string]> = [
    [project.devCommand, 'start your app'],
    [`open ${local}${CHECKOUT_PATH}`, testKey ? 'pay with 4242 4242 4242 4242' : 'a real checkout'],
    ['npx pocketsflow listen', 'payments reach your app live'],
    ['npx pocketsflow webhook https://…', 'once it is deployed'],
  ];
  const size = Math.max(...next.map(([command]) => command.length));
  note('Next steps', next.map(([command, why]) => `${c.accent(command)}${' '.repeat(size - command.length + 2)}${c.dim(`# ${why}`)}`));
  info('Deploying: add the 3 POCKETSFLOW_ variables to your host.');
  outro(`Ready. Take a ${testKey ? 'test ' : ''}payment.`);
  return 0;
}

interface PickedProduct {
  id: string;
  label: string;
}

async function pickProduct(client: Pocketsflow, flags: Flags, auto: boolean, currency: string): Promise<PickedProduct | null> {
  const wanted = str(flags.product);
  if (wanted) {
    try {
      const product = await client.products.get(wanted);
      ok(clean(product.name), wanted);
      return { id: wanted, label: product.name };
    } catch {
      try {
        const offer = await client.subscriptionOffers.get(wanted);
        ok(clean(offer.name), wanted);
        return { id: wanted, label: offer.name };
      } catch (error) {
        fail(`No product or plan ${wanted} for this key: ${messageOf(error)}`);
        return null;
      }
    }
  }

  const choices: Choice<PickedProduct | null>[] = [{ label: 'Create a new product', value: null }];
  if (!auto && !str(flags.name)) {
    const items = await catalog(client).then((all) => toItems(all, currency), () => []);
    for (const item of items) choices.push({ label: item.name, value: { id: item.id, label: item.name }, hint: item.price });
  }
  const existing = choices.length > 1 ? await select('Which product?', choices, { hints: 'all' }) : null;
  if (existing) return existing;

  const product = await describeProduct(flags, currency, auto);
  try {
    const saved = await saveProduct(client, product);
    ok(`Created "${clean(product.name)}"`, saved._id);
    return { id: saved._id, label: product.name };
  } catch (error) {
    fail(`Could not create the product: ${messageOf(error)}`);
    return null;
  }
}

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
  if (interactive()) intro('pocketsflow trigger');
  const live = !!env.POCKETSFLOW_API_KEY?.startsWith('pk_live_');
  const productId = env.POCKETSFLOW_PRODUCT_ID || idInCatalog(project.dir, type.startsWith('customer.'), live);
  const event = testEventBody(type, { productId, ref: str(flags.ref) });
  try {
    const result = await sendTestEvent(url, secret, event);
    const good = result.status >= 200 && result.status < 300;
    (good ? ok : fail)(`${type} → ${url}`, `HTTP ${result.status}`);
    if (result.body) info(clean(result.body));
    if (result.status === 400 && /signature/i.test(result.body))
      info(`Your server has another POCKETSFLOW_WEBHOOK_SECRET: restart it after changing ${project.envFile}.`);
    if (result.status === 404) info(`No route at ${WEBHOOK_PATH}. Run npx pocketsflow init, or pass --url.`);
    if (good && interactive()) {
      gap();
      outro('Your webhook works.');
    }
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
  let client: Pocketsflow;
  if (flags.live || flags.test) {
    // The app's .env holds one key, usually the test one: a side asked for by name never falls back to it.
    client = openSession(flags).client;
  } else {
    const apiKey = str(flags.key) ?? env.POCKETSFLOW_API_KEY;
    if (!apiKey || !KEY_PATTERN.test(apiKey)) {
      fail(`No POCKETSFLOW_API_KEY in ${project.envFile}. Run npx pocketsflow init first.`);
      return 1;
    }
    client = new Pocketsflow({ apiKey, baseUrl: apiUrlFrom(flags, env) });
  }
  if (interactive()) intro('pocketsflow webhook');
  else log();
  const secret = await registerEndpoint(client, appUrl);
  if (!secret) return 1;
  upsertEnv(path.join(project.dir, project.envFile), { POCKETSFLOW_WEBHOOK_SECRET: secret }, 'Pocketsflow');
  ok(project.envFile, 'POCKETSFLOW_WEBHOOK_SECRET updated');
  gap();
  info('Copy POCKETSFLOW_WEBHOOK_SECRET from the local configuration to your host’s secret manager, then redeploy.');
  gap();
  outro('Registered.');
  return 0;
}

/** What went wrong and what to do about it. */
function explain(error: unknown): string {
  if (error instanceof PocketsflowError) {
    if (error.status === 401) return 'That key no longer works. Sign in again: npx pocketsflow login';
    if (error.status === 402 && error.code === 'FLOWY_TOKENS_OUT') return 'You are out of Flowy tokens. Get more: npx pocketsflow topup';
    if (error.status === 403) return `This key is not allowed to do that: ${clean(error.message)}`;
    if (error.status === undefined && error.code !== 'TIMEOUT') return `Could not reach Pocketsflow (${clean(error.message)}). Check your connection.`;
  }
  return clean(messageOf(error));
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
export { fillEnv } from './account';
export { openSession, readConfig, writeConfig, configPath } from './config';
export { scaffold, envFile, callerPackageManager, nodeIsOld } from './create';
export { describe, displayName, keyFor, productFromFlags, productsFromJson } from './catalog';
export { forward, localTarget, missed, pickEvents, Seen } from './listen';
export { renderReply, sse, tokensFor } from './flowy';
export { productUrl } from './store';
export { clean, fit, width, wrap, bar } from './ui';
export { wordmark, banner } from './theme';
export { COMMANDS, help } from './help';

if (require.main === module) {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 18) {
    process.stderr.write('pocketsflow CLI needs Node.js 18 or newer.\n');
    process.exit(1);
  }
  main().then(
    (code) => {
      if (code) endRail();
      process.exit(code);
    },
    (error) => {
      if (error instanceof Cancelled) {
        endRail('Cancelled. Nothing else was changed.');
        process.exit(130);
      }
      if (process.argv.includes('--json')) {
        process.stderr.write(`${explain(error)}\n`);
        process.exit(1);
      }
      fail(explain(error));
      if (error instanceof NotSignedIn) info('No account yet? It is free: https://app.pocketsflow.com/signup');
      endRail();
      process.exit(1);
    }
  );
}
