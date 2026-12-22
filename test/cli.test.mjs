// The `pocketsflow` CLI (dist/cli.js), run against the built package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { constructWebhookEvent } from '../dist/index.mjs';

const require = createRequire(import.meta.url);
const cli = require('../dist/cli.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(here, '..', 'dist', 'cli.js');

function tempApp(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-cli-'));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

test('package.json exposes the pocketsflow bin, built with a shebang', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.bin.pocketsflow, 'dist/cli.js');
  assert.match(fs.readFileSync(BIN, 'utf8'), /^#!\/usr\/bin\/env node\n/);
  const help = execFileSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' });
  assert.match(help, /npx pocketsflow \[command\]/);
  for (const name of cli.COMMANDS) assert.match(help, new RegExp(`^    ${name}\\b`, 'm'));
  assert.equal(execFileSync(process.execPath, [BIN, '-v'], { encoding: 'utf8' }).trim(), pkg.version);
});

test('parseArgs: values, --no-x, booleans never eat the next word', () => {
  const parsed = cli.parseArgs(['trigger', '--yes', 'order.refunded', '--port', '4000', '--no-install', '--url=https://a.b/c?x=1']);
  assert.equal(parsed.command, 'trigger');
  assert.deepEqual(parsed.positional, ['order.refunded']);
  assert.equal(parsed.flags.yes, true);
  assert.equal(parsed.flags.port, '4000');
  assert.equal(parsed.flags.install, false);
  assert.equal(parsed.flags.url, 'https://a.b/c?x=1');
});

test('dashboardUrl follows the API host', () => {
  assert.equal(cli.dashboardUrl('https://api.pocketsflow.com'), 'https://app.pocketsflow.com');
  assert.equal(cli.dashboardUrl('https://api.staging.pocketsflow.com'), 'https://app.staging.pocketsflow.com');
  assert.equal(cli.dashboardUrl('http://localhost:4000'), 'https://app.pocketsflow.com');
});

test('detects Next.js App / Pages Router, src/, TypeScript, package manager', () => {
  const next = tempApp({
    'package.json': JSON.stringify({ dependencies: { next: '16' }, scripts: { dev: 'next dev' } }),
    'tsconfig.json': '{}',
    'src/app/page.tsx': '',
    'pnpm-lock.yaml': '',
  });
  const p = cli.detectProject(next);
  assert.equal(p.framework, 'next-app');
  assert.equal(p.srcDir, 'src');
  assert.equal(p.typescript, true);
  assert.equal(p.packageManager, 'pnpm');
  assert.equal(p.envFile, '.env.local');
  assert.equal(p.devCommand, 'pnpm dev');

  const pages = tempApp({ 'package.json': JSON.stringify({ dependencies: { next: '14' } }), 'pages/index.js': '' });
  assert.equal(cli.detectProject(pages).framework, 'next-pages');
  assert.equal(cli.detectProject(pages).typescript, false);

  const express = tempApp({ 'package.json': JSON.stringify({ type: 'module', dependencies: { express: '5' } }), 'yarn.lock': '' });
  const e = cli.detectProject(express);
  assert.equal(e.framework, 'express');
  assert.equal(e.envFile, '.env');
  assert.equal(e.packageManager, 'yarn');

  assert.equal(cli.detectProject(tempApp({})), null);
});

test('upsertEnv changes keys in place, appends new ones, keeps everything else', () => {
  const dir = tempApp({ '.env.local': '# mine\nDATABASE_URL="postgres://x"\nPOCKETSFLOW_API_KEY=pk_test_old\n' });
  const file = path.join(dir, '.env.local');
  cli.upsertEnv(file, { POCKETSFLOW_API_KEY: 'pk_test_new', POCKETSFLOW_PRODUCT_ID: 'prod_1' }, 'Pocketsflow');
  assert.equal(
    fs.readFileSync(file, 'utf8'),
    '# mine\nDATABASE_URL="postgres://x"\nPOCKETSFLOW_API_KEY=pk_test_new\n\n# Pocketsflow\nPOCKETSFLOW_PRODUCT_ID=prod_1\n'
  );
  assert.deepEqual(cli.readEnv(file), {
    DATABASE_URL: 'postgres://x',
    POCKETSFLOW_API_KEY: 'pk_test_new',
    POCKETSFLOW_PRODUCT_ID: 'prod_1',
  });
  // A new env file is readable by its owner only.
  const fresh = path.join(dir, '.env');
  cli.upsertEnv(fresh, { POCKETSFLOW_API_KEY: 'pk_test_x' }, 'Pocketsflow');
  assert.equal(fs.readFileSync(fresh, 'utf8'), '# Pocketsflow\nPOCKETSFLOW_API_KEY=pk_test_x\n');
  if (process.platform !== 'win32') assert.equal(fs.statSync(fresh).mode & 0o777, 0o600);
});

test('isGitIgnored understands the usual .env patterns', () => {
  assert.equal(cli.isGitIgnored(tempApp({ '.gitignore': '.env*.local\n' }), '.env.local'), true);
  assert.equal(cli.isGitIgnored(tempApp({ '.gitignore': '/.env*\n' }), '.env'), true);
  assert.equal(cli.isGitIgnored(tempApp({ '.gitignore': 'node_modules\n' }), '.env.local'), false);
  assert.equal(cli.isGitIgnored(tempApp({ '.gitignore': '.env\n!.env.local\n' }), '.env.local'), false);
  assert.equal(cli.isGitIgnored(tempApp({}), '.env'), false);
});

test('templates: Next.js App Router routes, TypeScript and JavaScript', () => {
  const ts = cli.generate({ framework: 'next-app', srcDir: '', typescript: true, esm: false });
  assert.deepEqual(
    ts.files.map((f) => f.path),
    ['app/api/checkout/route.ts', 'app/api/pocketsflow/webhook/route.ts']
  );
  const webhook = ts.files[1].content;
  assert.match(webhook, /constructWebhookEvent<PocketsflowEvent>\(raw, req\.headers, process\.env\.POCKETSFLOW_WEBHOOK_SECRET/);
  assert.match(webhook, /await req\.text\(\)/);
  assert.match(ts.files[0].content, /Response\.redirect\(session\.url, 303\)/);

  const js = cli.generate({ framework: 'next-app', srcDir: 'src', typescript: false, esm: false });
  assert.deepEqual(
    js.files.map((f) => f.path),
    ['src/app/api/checkout/route.js', 'src/app/api/pocketsflow/webhook/route.js']
  );
  for (const file of js.files) assert.doesNotMatch(file.content, /: Request|<PocketsflowEvent>|type /);
});

test('templates: Pages Router turns off the body parser; Express gets wiring lines', () => {
  const pages = cli.generate({ framework: 'next-pages', srcDir: '', typescript: true, esm: false });
  assert.match(pages.files[1].content, /bodyParser: false/);
  const express = cli.generate({ framework: 'express', srcDir: '', typescript: false, esm: false });
  assert.equal(express.files[0].path, 'pocketsflow.cjs');
  assert.match(express.files[0].content, /express\.raw\(/);
  assert.match(express.files[0].content, /module\.exports = \{ pocketsflowRouter \}/);
  assert.match(express.wiring.join('\n'), /before express\.json\(\)/);
});

test('trigger events are signed like Pocketsflow signs them', async () => {
  const secret = 'whsec_local_test';
  let received;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received = constructWebhookEvent(body, req.headers, secret);
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"received":true}');
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/pocketsflow/webhook`;
  try {
    const event = cli.testEventBody('order.completed', { productId: 'prod_9', ref: 'user_7' });
    const result = await cli.sendTestEvent(url, secret, event);
    assert.equal(result.status, 200);
    assert.equal(received.type, 'order.completed');
    assert.equal(received.clientReferenceId, 'user_7');
    assert.equal(received.product.id, 'prod_9');
    assert.equal(received.test, true);
    assert.match(received.order.id, /^test_order_/);

    const sub = cli.testEventBody('customer.subscription.deleted');
    assert.equal(sub.subscriptionCustomer.active, false);
  } finally {
    server.close();
  }
});

test('trigger command: signed event to the app, clear failure without a secret', async () => {
  const secret = 'whsec_local_cmd';
  let got;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        got = constructWebhookEvent(body, req.headers, secret);
        res.writeHead(200).end('ok');
      } catch {
        res.writeHead(400).end('Bad signature');
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = String(server.address().port);
  const app = tempApp({
    'package.json': JSON.stringify({ dependencies: { next: '16' } }),
    'app/page.tsx': '',
    '.env.local': `POCKETSFLOW_WEBHOOK_SECRET=${secret}\nPOCKETSFLOW_PRODUCT_ID=prod_x\n`,
  });
  const run = (args, cwd = app) =>
    new Promise((resolve) => {
      const child = require('node:child_process').spawn(process.execPath, [BIN, ...args], { cwd, env: { ...process.env, NO_COLOR: '1' } });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.on('close', (code) => resolve({ code, out }));
    });
  try {
    const okRun = await run(['trigger', 'order.refunded', '--port', port, '--ref', 'u1']);
    assert.equal(okRun.code, 0, okRun.out);
    assert.match(okRun.out, /order\.refunded → http:\/\/localhost:\d+\/api\/pocketsflow\/webhook  HTTP 200/);
    assert.equal(got.type, 'order.refunded');
    assert.equal(got.product.id, 'prod_x');

    // An app made with `create` keeps its ids in pocketsflow.json.
    fs.writeFileSync(path.join(app, '.env.local'), `POCKETSFLOW_WEBHOOK_SECRET=${secret}\n`);
    const products = [
      { type: 'subscription', ids: { test: { monthly: 'plan_m' }, live: {} } },
      { type: 'credits', ids: { test: { once: 'pack' }, live: {} } },
    ];
    fs.writeFileSync(path.join(app, 'pocketsflow.json'), JSON.stringify({ products }));
    await run(['trigger', '--port', port]);
    assert.equal(got.product.id, 'pack');
    await run(['trigger', 'customer.subscription.created', '--port', port]);
    assert.equal(got.subscription.id, 'plan_m');

    const noSecret = await run(['trigger'], tempApp({ 'package.json': '{}' }));
    assert.equal(noSecret.code, 1);
    assert.match(noSecret.out, /No POCKETSFLOW_WEBHOOK_SECRET in \.env\. Run npx pocketsflow init first\./);
  } finally {
    server.close();
  }
});

test('init without a package.json says where to run it', () => {
  const result = spawnSync(process.execPath, [BIN, 'init'], { cwd: tempApp({}), encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /No package\.json here\. Run this in your app's folder\./);
});

test('browser sign-in: loopback + PKCE, state checked, key returned', async () => {
  let authorize;
  const api = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      if (req.url.startsWith('/oauth/token')) {
        const form = new URLSearchParams(body);
        const challenge = createHash('sha256').update(form.get('code_verifier')).digest('base64url');
        const okRequest =
          form.get('client_id') === 'pocketsflow-cli' &&
          form.get('code') === 'mcp_code_1' &&
          form.get('redirect_uri') === authorize.get('redirect_uri') &&
          challenge === authorize.get('code_challenge');
        res.writeHead(okRequest ? 200 : 400, { 'content-type': 'application/json' });
        res.end(JSON.stringify(okRequest ? { api_key: 'pk_test_fromcli', key_mode: 'test', scope: 'read write' } : { error: 'invalid_grant' }));
      } else res.writeHead(404).end();
    });
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  const apiUrl = `http://127.0.0.1:${api.address().port}`;
  try {
    const result = await cli.signInWithBrowser({
      apiUrl,
      mode: 'test',
      onOpen: () => undefined,
      openBrowser: async (url) => {
        authorize = new URL(url).searchParams;
        assert.equal(authorize.get('client_id'), 'pocketsflow-cli');
        assert.equal(authorize.get('code_challenge_method'), 'S256');
        assert.equal(authorize.get('key_mode'), 'test');
        const callback = new URL(authorize.get('redirect_uri'));
        assert.equal(callback.hostname, '127.0.0.1');
        // A forged callback with the wrong state is refused, the real one works.
        const forged = await fetch(`${callback}?code=evil&state=wrong`);
        assert.equal(forged.status, 400);
        const page = await fetch(`${callback}?code=mcp_code_1&state=${authorize.get('state')}`);
        assert.match(await page.text(), /You’re signed in/);
      },
    });
    assert.deepEqual(result, { apiKey: 'pk_test_fromcli', mode: 'test', scopes: ['read', 'write'] });
  } finally {
    api.close();
  }
});

test('browser sign-in: a cancel in the browser ends with a clear error', async () => {
  await assert.rejects(
    cli.signInWithBrowser({
      apiUrl: 'http://127.0.0.1:9',
      mode: 'test',
      onOpen: () => undefined,
      openBrowser: async (url) => {
        const params = new URL(url).searchParams;
        await fetch(`${params.get('redirect_uri')}?error=access_denied&state=${params.get('state')}`);
      },
    }),
    /You cancelled in the browser\./
  );
});
