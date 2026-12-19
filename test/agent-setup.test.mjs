import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const bin = path.join(root, 'dist/cli.js');
const require = createRequire(import.meta.url);
function fixture(t, dependencies = {}, pkg = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-setup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (p) => path.join(dir, p);
  const write = (p, value) => {
    fs.mkdirSync(path.dirname(file(p)), { recursive: true });
    fs.writeFileSync(file(p), value);
  };
  write('package.json', JSON.stringify({ dependencies, ...pkg }));
  function run(args, status = 0) {
    const result = spawnSync(process.execPath, [bin, ...args], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 5000,
      env: { ...process.env, POCKETSFLOW_API_KEY: 'pk_live_doNotUse', POCKETSFLOW_API_URL: 'http://127.0.0.1:1' },
    });
    assert.equal(result.status, status, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /doNotUse|fromTheFile/);
    return args.includes('--json') ? JSON.parse(result.stdout) : result.stdout;
  }
  return { file, write, run, read: (p) => fs.readFileSync(file(p), 'utf8') };
}

test('zero-config setup uses the packaged SDK, no app code, credentials or installation', (t) => {
  const f = fixture(
    t,
    { next: '16', '@clerk/nextjs': '7', pg: '8', typescript: '5' },
    { packageManager: 'pnpm@10' }
  );
  f.write('src/app/page.tsx', 'existing');
  f.write('.env.local', 'POCKETSFLOW_API_KEY=pk_live_fromTheFile');
  f.write('node_modules/pocketsflow/index.js', 'throw Error("should never be loaded")');
  const args = ['setup', '--json', '--credits', '250', '--price', '9.99', '--name', '<script>alert(1)</script>'];
  const plan = f.run([...args, '--dry-run']);
  assert.equal(plan.status, 'planned');
  assert.equal(plan.packageManager, 'pnpm');
  assert.deepEqual(plan.auth, ['@clerk/nextjs']);
  assert.deepEqual(plan.database, ['pg']);
  assert.equal(plan.hostedCheckoutTested, false);
  assert.equal(plan.plan.priceLabel, '$9.99');
  assert.equal(plan.plan.credits, 250);
  assert.equal(fs.existsSync(f.file('pocketsflow')), false);
  assert.equal(fs.existsSync(f.file('src/app/api')), false);
  const generated = f.run(args);
  assert.equal(generated.status, 'scaffolded');
  assert.deepEqual(generated.files, plan.files);
  assert.ok(generated.checks.includes('refund'));
  assert.ok(generated.files.every((x) => x.action === 'create'));
  assert.match(f.read('pocketsflow/payments.ts'), /await auth\(\)/);
  assert.match(f.read('pocketsflow/store.ts'), /FOR UPDATE/);
  assert.doesNotMatch(f.read('pocketsflow/preview.html'), /<script>alert/);
  assert.match(f.read('src/app/api/pocketsflow/webhook/route.ts'), /handlers.webhook/);
  assert.equal(f.read('.env.local'), 'POCKETSFLOW_API_KEY=pk_live_fromTheFile');
  assert.equal(f.read('src/app/page.tsx'), 'existing');
  assert.ok(f.run(args).files.every((x) => x.action === 'keep'));
  f.write('pocketsflow/payments.ts', '// my changes');
  assert.deepEqual(f.run(args, 2).conflicts, ['pocketsflow/payments.ts']);
  assert.equal(f.read('pocketsflow/payments.ts'), '// my changes');
});

test('headless init is local, including when a live key is present', (t) => {
  const f = fixture(t);
  assert.match(f.run(['init']), /Local SDK checks passed/);
  assert.equal(JSON.parse(f.read('pocketsflow/plan.json')).model, 'once');
  assert.equal(fs.existsSync(f.file('.env')), false);
  assert.equal(fs.existsSync(f.file('node_modules')), false);
});

test('reject invalid plans, connection flags and forced writes without side effects', (t) => {
  const f = fixture(t);
  for (const bad of [
    ['--model', 'other'],
    ['--price', '-4'],
    ['--credits', '2.1'],
    ['--model', 'once', '--credits', '5'],
    ['--live'],
    ['--install'],
    ['--force'],
    ['--key', 'pk_live_doNotUse'],
  ]) {
    assert.equal(f.run(['init', '--agent', '--json', ...bad], 1).status, 'error');
  }
  assert.match(f.run(['connect', '--product', 'demo'], 1), /interactive terminal/);
  assert.deepEqual(fs.readdirSync(f.file('.')), ['package.json']);
});

test('preserve other billing code and prevent competing Next routes even across extensions', (t) => {
  const f = fixture(t, { next: '16', stripe: '20' });
  f.write('pages/api/checkout.js', 'old handler');
  const args = ['setup', '--json', '--model', 'subscription'];
  assert.equal(f.run(args, 2).status, 'blocked');
  assert.ok(!fs.existsSync(f.file('pocketsflow')));
  f.write('pages/api/pocketsflow/checkout.ts', 'another handler');
  assert.ok(f.run([...args, '--alongside'], 2).conflicts.includes('pages/api/pocketsflow/checkout.ts'));
  assert.ok(!fs.existsSync(f.file('pocketsflow')));
  fs.unlinkSync(f.file('pages/api/pocketsflow/checkout.ts'));
  const r = f.run([...args, '--alongside']);
  assert.equal(r.framework, 'next-pages');
  assert.ok(r.checks.includes('cancellation'));
  assert.match(f.read('pages/api/pocketsflow/webhook.js'), /bodyParser: false/);
  assert.equal(f.read('pages/api/checkout.js'), 'old handler');
});

test('a symlink anywhere in the output path prevents every write', (t) => {
  const f = fixture(t, { next: '16' });
  fs.mkdirSync(f.file('app'));
  fs.mkdirSync(f.file('external'));
  fs.symlinkSync(f.file('external'), f.file('app/api'), 'junction');
  const result = f.run(['setup', '--json'], 2);
  assert.ok(result.conflicts.length);
  assert.deepEqual(fs.readdirSync(f.file('external')), []);
  assert.ok(!fs.existsSync(f.file('pocketsflow')));
});

test('generated CJS router fails closed, and copied fixture runs independently', (t) => {
  const f = fixture(t, { express: '5' });
  const result = f.run(['init', '--agent', '--json']);
  assert.equal(result.framework, 'express');
  fs.mkdirSync(f.file('node_modules'));
  fs.symlinkSync(root, f.file('node_modules/pocketsflow'), 'junction');
  assert.equal(require(f.file('pocketsflow/payments.cjs')).payments(), null);
  assert.equal(typeof require(f.file('pocketsflow/router.cjs')).pocketsflowRouter, 'function');
  const check = spawnSync(process.execPath, [f.file('pocketsflow/verify.cjs')], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /single grant/);
});

test('typed Node server compiles against the built SDK with strict checks', (t) => {
  const f = fixture(t, { typescript: '5', 'better-auth': '1', '@prisma/client': '6' });
  const result = f.run(['setup', '--json']);
  assert.equal(result.framework, 'node');
  assert.deepEqual(result.auth, ['better-auth']);
  assert.match(f.read('pocketsflow/payments.ts'), /return null/);
  fs.mkdirSync(f.file('node_modules'));
  fs.symlinkSync(root, f.file('node_modules/pocketsflow'), 'junction');
  const program = ts.createProgram([f.file('pocketsflow/router.ts')], {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    typeRoots: [path.join(root, 'node_modules/@types')],
    types: ['node'],
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.deepEqual(
    diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')),
    []
  );
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'dist/index.d.ts'), 'utf8'), /undici_types.Response/);
});

test('test account handoff checks the mode, plan and file safety with a mocked browser and API', async (t) => {
  const { linkTestProduct } = require(bin);
  const f = fixture(t);
  f.run(['setup', '--credits', '250']);
  const dir = f.file('.');
  const response = { _id: 'pack1', testMode: true, creditPack: { enabled: true, credits: 500 } };
  const signIn = async (options) => {
    assert.equal(options.mode, 'test');
    return { apiKey: 'pk_test_fixture', mode: 'test' };
  };
  const savedFetch = globalThis.fetch;
  const originals = Object.entries(process.env).filter(([key]) => key.startsWith('POCKETSFLOW_'));
  for (const [k] of originals) delete process.env[k];
  t.after(() => {
    globalThis.fetch = savedFetch;
    Object.assign(process.env, Object.fromEntries(originals));
  });
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push([opts.method, String(url)]);
    return new Response(JSON.stringify(response), { headers: { 'content-type': 'application/json' } });
  };
  assert.equal(await linkTestProduct(dir, 'pack1', async () => ({ mode: 'live', apiKey: 'pk_live_fixture' })), 1);
  assert.equal(calls.length, 0);
  assert.equal(await linkTestProduct(dir, 'pack1', signIn), 1);
  assert.ok(!fs.existsSync(f.file('.env')));
  response.creditPack.credits = 250;
  response.testMode = false;
  assert.equal(await linkTestProduct(dir, 'pack1', signIn), 1);
  response.testMode = true;
  f.write('.env', 'OTHER=preserved\n');
  assert.equal(await linkTestProduct(dir, 'pack1', signIn), 0);
  assert.match(f.read('.env'), /OTHER=preserved/);
  assert.match(f.read('.env'), /POCKETSFLOW_PRODUCT_ID=pack1/);
  assert.match(f.read('.gitignore'), /^\.env$/m);
  assert.equal(await linkTestProduct(dir, 'pack1', signIn), 1);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(([method, url]) => method === 'GET' && url.endsWith('/products/pack1')));
});

test('do not pick a generic workspace root or shadow a differently named module', (t) => {
  const root = fixture(t, {}, { workspaces: ['apps/*'] });
  assert.match(root.run(['setup', '--json'], 1).error, /Workspace root/);
  const app = fixture(t, { next: '16', typescript: '5' });
  app.write('pocketsflow/payments.js', 'existing');
  assert.deepEqual(app.run(['setup', '--json'], 2).conflicts, ['pocketsflow/payments.js']);
  assert.ok(!fs.existsSync(app.file('app')));
});
