/** The seller and Flowy commands, run as a person runs them, against a stand-in API. */
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(here, '..', 'dist', 'cli.js');
const cli = createRequire(import.meta.url)(BIN);
const KEY = 'pk_test_abcdefgh12345678';

const temp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `pf-${name}-`));
let server;
let api;
let calls = [];
const tokens = {
  balance: 2, purchased: 0, monthly: 150, tier: 'free', renewsAt: '2027-01-01T00:00:00Z', costs: { message: 4, build: 100 },
  packs: [{ id: 'small', tokens: 1000, priceCents: 500 }],
  custom: { minCents: 500, maxCents: 50000, steps: [{ fromCents: 1000, perDollar: 220 }, { fromCents: 0, perDollar: 200 }] },
};

before(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://x');
      const body = raw ? JSON.parse(raw) : undefined;
      const call = `${req.method} ${url.pathname}`;
      calls.push({ call, body, auth: req.headers.authorization, query: Object.fromEntries(url.searchParams) });
      const send = (value, status = 200) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(value));
      };
      if (/revoked/.test(req.headers.authorization)) return send({ error: 'Invalid API key' }, 401);
      if (call === 'GET /users/me') return send({ userId: 'u', email: 'mira@example.com', creatorName: 'Mira\u001b[2J', subdomain: 'mira', currency: 'USD', canSell: true });
      if (call === 'GET /products') return send([{ _id: 'p1', name: 'Presets', price: 39, published: true, slug: 'presets' }]);
      if (call === 'GET /subscriptions') return send([]);
      if (call === 'GET /payments') {
        return send({
          payments: [{ _id: 'o1', createdAt: '2020-01-02T03:04:05Z', productId: 'p1', buyerEmail: 'a@b.co\u001b]0;x\u0007', amount: 39, currency: 'usd', isRefunded: true }],
          pagination: { totalCount: 1 },
        });
      }
      if (call === 'POST /checkout/sessions') return send({ id: 'cs', url: 'https://app.pocketsflow.com/checkout/cs' });
      if (call === 'GET /flowy/tokens') return send(tokens);
      if (call === 'POST /flowy/tokens/checkout') return send({ url: 'https://pay.example/tokens' });
      if (call === 'POST /flowy/messages') {
        if (body.message === 'broke') return send({ code: 'FLOWY_TOKENS_OUT', message: "You're out of Flowy tokens.", tokens }, 402);
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('event: progress\ndata: {"type":"text","text":"You ma"}\n\n: ping\n\nevent: do');
        setTimeout(() => {
          const message = { role: 'assistant', content: 'You made **$39**. See [Orders](/orders).\u001b[31m', choices: ['More'], actionIds: body.message === 'act' ? ['a1'] : [] };
          res.end(`ne\ndata: ${JSON.stringify({ messages: [message], actions: [{ id: 'a1', status: 'pending', title: 'x', fields: [] }] })}\n\n`);
        }, 20);
        return;
      }
      send({ error: `no ${call}` }, 404);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  api = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const home = temp('home');
function run(args, { env = {}, cwd = temp('cwd') } = {}) {
  calls = [];
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [BIN, ...args],
      { cwd, env: { PATH: process.env.PATH, XDG_CONFIG_HOME: home, APPDATA: home, POCKETSFLOW_API_URL: api, POCKETSFLOW_NO_BROWSER: '1', ...env } },
      (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr })
    );
  });
}

test('without a sign-in, commands say how to get one', async () => {
  const { code, stdout } = await run(['orders']);
  assert.equal(code, 1);
  assert.match(stdout, /npx pocketsflow login/);
  assert.equal(calls.length, 0);
});

test('login saves the key for this user only, whoami reads it, logout forgets it', async () => {
  assert.equal((await run(['login', '--key', KEY])).code, 0);
  const file = path.join(home, 'pocketsflow', 'config.json');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).test.apiKey, KEY);
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);

  const who = await run(['whoami']);
  assert.match(who.stdout, /mira@example\.com/);
  assert.ok(!who.stdout.includes(KEY), 'the key is masked');
  assert.ok(!who.stdout.includes('\u001b'), 'names cannot drive the terminal');
  assert.equal(calls[0].auth, `Bearer ${KEY}`);

  await run(['logout']);
  assert.ok(!fs.existsSync(file));
});

test('login puts a test key in an app that waits for one, and only there', () => {
  const dir = temp('app');
  assert.equal(cli.fillEnv(dir, KEY), false);
  fs.writeFileSync(path.join(dir, '.env'), 'POCKETSFLOW_API_KEY=\nAPP_URL=x\n');
  assert.equal(cli.fillEnv(dir, KEY), false, 'not while git would pick the file up');
  fs.writeFileSync(path.join(dir, '.gitignore'), '.env\n');
  assert.equal(cli.fillEnv(dir, KEY), true);
  assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), `POCKETSFLOW_API_KEY=${KEY}\nAPP_URL=x\n`);
  assert.equal(cli.fillEnv(dir, 'pk_test_other'), false, 'a key that is there stays');

  const tracked = temp('tracked');
  fs.writeFileSync(path.join(tracked, '.env'), 'POCKETSFLOW_API_KEY=\n');
  fs.writeFileSync(path.join(tracked, '.gitignore'), '.env\n');
  execFileSync('git', ['init', '-q'], { cwd: tracked });
  execFileSync('git', ['add', '-f', '.env'], { cwd: tracked });
  assert.equal(cli.fillEnv(tracked, KEY), false, 'not when git already tracks the file');
});

test('webhook --live never registers with the test key of the app', async () => {
  const dir = temp('live');
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  fs.writeFileSync(path.join(dir, '.env'), `POCKETSFLOW_API_KEY=${KEY}\n`);
  calls = [];
  const out = await run(['webhook', 'https://example.com', '--live'], { cwd: dir });
  assert.notEqual(out.code, 0);
  assert.match(out.stdout + out.stderr, /login --live/);
  assert.equal(calls.length, 0);
});

test('listen: the log is read back to what already arrived', async () => {
  const start = Date.parse('2026-12-22T10:00:00Z');
  const log = Array.from({ length: 130 }, (_, i) => ({ _id: `d${i}`, sentDate: new Date(start + i * 1000).toISOString() })).reverse();
  const seen = new cli.Seen(start + 10_000);
  const pages = [];
  const found = await cli.missed(async (page) => (pages.push(page), log.slice((page - 1) * 50, page * 50)), seen);
  assert.deepEqual([found.length, found[0]._id, found.at(-1)._id], [120, 'd10', 'd129']);
  assert.deepEqual(pages, [1, 2, 3]);
});

test('listen: an event the app could not take is worth another try, a refusal is not', async () => {
  let status = 500;
  const app = http.createServer((req, res) => res.writeHead(status).end());
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${app.address().port}/hook`;
  const send = () => cli.forward({ _id: 'd', event: 'order.completed', webhookData: '{}' }, target, 'whsec_x', 2);
  assert.equal(await send(), false);
  status = 400;
  assert.equal(await send(), true);
  status = 200;
  assert.equal(await send(), true);
  await new Promise((resolve) => app.close(resolve));
  assert.equal(await send(), false, 'nothing listens there');
});

test('orders: a table for people, JSON for scripts', async () => {
  const table = await run(['orders', '--key', KEY]);
  assert.match(table.stdout, /Presets\s+a@b\.co\s.*\$39\.00\s+refunded/);
  const data = await run(['orders', '--key', KEY, '--json', '--limit', '5']);
  assert.equal(JSON.parse(data.stdout)[0]._id, 'o1');
  assert.equal(calls.find((c) => c.call === 'GET /payments').query.pageSize, '5');
  assert.equal((await run(['orders', '--key', KEY, '--limit', '5000'])).code, 1);
});

test('a revoked key: --json keeps stdout clean', async () => {
  const { code, stdout, stderr } = await run(['orders', '--json', '--key', 'pk_test_revoked1']);
  assert.equal(code, 1);
  assert.equal(stdout, '');
  assert.match(stderr, /Sign in again/);
});

test('--live never falls back to a test key', async () => {
  const { code, stdout } = await run(['orders', '--live', '--key', KEY]);
  assert.equal(code, 1);
  assert.match(stdout, /login --live/);
});

test('keys only travel over https, or to this computer', async () => {
  const { code, stdout } = await run(['orders', '--key', KEY, '--api-url', 'http://example.com']);
  assert.equal(code, 1);
  assert.match(stdout, /https/);
});

test('productUrl: the business address in live mode', () => {
  assert.equal(cli.productUrl({ id: 'p1', slug: 'presets' }, 'mira', 'https://api.pocketsflow.com'), 'https://mira.pocketsflow.com/presets');
  assert.equal(cli.productUrl({ id: 'p1' }, 'evil.com/', 'https://api.pocketsflow.com'), 'https://app.pocketsflow.com/p1');
});

test('listen only sends to this computer', () => {
  assert.equal(cli.localTarget({}, 3000), 'http://localhost:3000/api/pocketsflow/webhook');
  assert.equal(cli.localTarget({ url: 'localhost:4000' }, 3000), 'http://localhost:4000/api/pocketsflow/webhook');
  assert.throws(() => cli.localTarget({ url: 'https://example.com/hook' }, 3000), /only sends to this computer/);
  assert.throws(() => cli.pickEvents('order.nope'), /Unknown event/);
  assert.deepEqual(cli.pickEvents('order.completed, order.refunded'), ['order.completed', 'order.refunded']);
});

test('create: an app with its own name, a key slot git ignores, and next steps', async () => {
  const cwd = temp('create');
  const { code, stdout } = await run(['create', 'my-app', '--sell', 'subscription', '--price', '12', '--trial', '7', '--no-install', '--yes'], { cwd });
  assert.equal(code, 0, stdout);
  const app = path.join(cwd, 'my-app');
  const read = (file) => fs.readFileSync(path.join(app, file), 'utf8');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.name, 'my-app');
  assert.equal(pkg.dependencies.pocketsflow, `^${JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`);
  const catalog = JSON.parse(read('pocketsflow.json'));
  assert.equal(catalog.name, 'My App');
  assert.deepEqual(catalog.products, [
    { key: 'pro', name: 'Pro', ids: { test: {}, live: {} }, type: 'subscription', price: { monthly: 12, yearly: 120 }, trialDays: 7 },
  ]);
  assert.match(read('README.md'), /^# My App$/m);
  assert.match(read('.gitignore'), /^\.env$/m);
  assert.match(read('.env'), /^POCKETSFLOW_API_KEY=$/m);
  assert.match(read('.env'), /^BETTER_AUTH_SECRET=[0-9a-f]{64}$/m);
  assert.ok(!fs.existsSync(path.join(app, 'node_modules')));
  assert.match(stdout, /npm install/);
  assert.equal((await run(['create', 'my-app', '--yes', '--no-install'], { cwd })).code, 1, 'never writes over an app');
});

test('create: products from flags and from JSON', () => {
  assert.deepEqual(cli.productFromFlags({ billing: 'yearly', price: '99' }, 'subscription').price, { yearly: 99 });
  assert.equal(cli.productFromFlags({ credits: '2000', price: '29.99' }, 'credits').name, '2,000 credits');
  assert.equal(cli.productFromFlags({ devices: '5' }, 'license').devices, 5);
  assert.throws(() => cli.productFromFlags({ price: 'free' }, 'credits'), /not a price/);
  assert.throws(() => cli.productFromFlags({ billing: 'weekly' }, 'subscription'), /--billing/);

  const many = cli.productsFromJson(
    JSON.stringify([
      { type: 'subscription', name: 'Pro', price: { monthly: 19 }, features: ['A', 3] },
      { type: 'subscription', name: 'Pro', price: { yearly: 190 }, trialDays: 14 },
      { type: 'credits', name: '500 credits', price: 9, credits: 500 },
    ])
  );
  assert.deepEqual(many.map((p) => p.key), ['pro', 'pro-2', '500-credits']);
  assert.deepEqual(many[0].features, ['A']);
  assert.equal(cli.describe(many[1], 'USD'), '$190 a year, 14 days free');
  for (const bad of ['nope', '[]', '[{"type":"gift"}]', '[{"type":"credits","name":"x","price":-1,"credits":5}]', '[{"type":"subscription","name":"x"}]'])
    assert.throws(() => cli.productsFromJson(bad), bad);
  assert.equal(cli.nodeIsOld('20.19.0'), true);
  assert.equal(cli.nodeIsOld('22.16.0'), false);
});

test('listen: never asks twice for what arrived', () => {
  const seen = new cli.Seen(Date.parse('2026-12-22T10:00:00Z'));
  assert.deepEqual([seen.after(), seen.ids()], ['2026-12-22T10:00:00.000Z', []]);
  seen.add('a', '2026-12-22T10:01:00Z');
  seen.add('b', '2026-12-22T10:01:30Z');
  assert.equal(seen.after(), '2026-12-22T10:01:15.000Z');
  assert.deepEqual(seen.ids(), ['b']);
  for (let i = 0; i < 300; i++) seen.add(`n${i}`, new Date(Date.parse('2026-12-22T10:02:00Z') + i).toISOString());
  assert.ok(seen.ids().length <= 200);
  assert.ok(Date.parse(seen.after()) >= Date.parse('2026-12-22T10:02:00Z') + 100, 'a full window starts later');
});

test('flowy: one question, one plain answer, with full links', async () => {
  const { code, stdout } = await run(['flowy', 'How', 'much?', '--key', KEY]);
  assert.equal(code, 0);
  assert.match(stdout, /You made \$39\. See Orders https:\/\/app\.pocketsflow\.com\/orders\./);
  assert.ok(!stdout.includes('\u001b'));
  assert.deepEqual(calls[0].body, { message: 'How much?' });
  const data = await run(['flowy', 'How much?', '--json', '--key', KEY]);
  assert.equal(JSON.parse(data.stdout).messages[0].choices[0], 'More');
});

test('flowy: a change is never made without a yes', async () => {
  const { stdout } = await run(['flowy', 'act', '--key', KEY]);
  assert.match(stdout, /needs your yes/);
  assert.ok(!calls.some((c) => /confirm/.test(c.call)));
});

test('flowy: out of tokens says how to get more', async () => {
  const { code, stdout } = await run(['flowy', 'broke', '--key', KEY]);
  assert.equal(code, 1);
  assert.match(stdout, /npx pocketsflow topup/);
});

test('topup: only ever a link to pay on', async () => {
  const { code, stdout } = await run(['topup', '--pack', 'small', '--json', '--key', KEY]);
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(stdout), { url: 'https://pay.example/tokens' });
  assert.deepEqual(calls.at(-1).body, { pack: 'small' });
  await run(['topup', '--amount', '25', '--key', KEY]);
  assert.deepEqual(calls.at(-1).body, { amountCents: 2500 });
  assert.equal((await run(['topup', '--amount', '2', '--key', KEY])).code, 1);
  assert.equal((await run(['topup', '--pack', 'huge', '--key', KEY])).code, 1);
  assert.equal(cli.tokensFor(1000, tokens.custom), 2200);
  assert.equal(cli.tokensFor(999, tokens.custom), 1998);
});

test('renderReply hides the choices block, even half written', () => {
  assert.deepEqual(cli.renderReply('Hi\n\n\n- one\n[[choices]]\n- a', 'https://app.x'), ['Hi', '', '• one']);
});

test('every command has help, and the wordmark fits 80 columns', () => {
  for (const name of cli.COMMANDS) assert.match(cli.help(name), new RegExp(`npx pocketsflow ${name}`));
  assert.ok(cli.banner('1.2.3', 80).every((row) => cli.width(row) <= 80));
  assert.ok(cli.banner('1.2.3', 40).every((row) => cli.width(row) <= 40));
  assert.deepEqual(cli.wrap('one two three', 7), ['one two', 'three']);
});

test('flowy: an event split between \\r and \\n still arrives', async () => {
  const bytes = new TextEncoder().encode('event: done\r\ndata: {"text":"Hé"}\r\n\r\n');
  for (let cut = 1; cut < bytes.length; cut++) {
    const got = [];
    for await (const event of cli.sse((async function* () { yield bytes.slice(0, cut); yield bytes.slice(cut); })())) got.push(event);
    assert.deepEqual(got, [['done', { text: 'Hé' }]], `cut at ${cut}`);
  }
});
