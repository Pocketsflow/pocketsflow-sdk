import * as fs from 'node:fs';
import * as path from 'node:path';
import { PAYMENT_PATHS } from '../payments';
import { detectProject, installCommand, readPackageJson, type Project } from './project';
import { agentFiles, type Plan, type Stack } from './agent-templates';
import type { GeneratedFile } from './templates';

type Flags = Record<string, string | boolean>;

function detectStack(project: Project): Stack {
  const pkg = readPackageJson(project.dir)!;
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const match = (pattern: RegExp) => deps.filter((key) => pattern.test(key)).sort();
  const auth = match(
    /^(?:@clerk\/(?:nextjs|express|clerk-react)|next-auth|better-auth|@supabase\/(?:ssr|supabase-js)|@auth0\/nextjs-auth0|firebase-admin|passport|@auth\/core)$/
  );
  const database = match(
    /^(?:pg|postgres|@prisma\/client|drizzle-orm|mongoose|mongodb|@supabase\/supabase-js|better-sqlite3|mysql2|@neondatabase\/serverless)$/
  );
  const providers = match(
    /^(?:stripe|@stripe\/stripe-js|@lemonsqueezy\/lemonsqueezy\.js|@paddle\/paddle-node-sdk|@polar-sh\/sdk|dodopayments|@paypal\/paypal-server-sdk)$/
  );
  return {
    auth,
    database,
    providers,
    clerk: project.framework === 'next-app' && auth.includes('@clerk/nextjs'),
    postgres: database.includes('pg'),
  };
}

function getPlan(flags: Flags): Plan {
  for (const key of Object.keys(flags)) {
    if (!['agent', 'dry-run', 'json', 'alongside', 'yes', 'model', 'credits', 'name', 'price'].includes(key)) {
      throw new Error('Unsupported setup option. Use setup --help. Account and install flags are not allowed.');
    }
    if (!['model', 'credits', 'name', 'price'].includes(key) && flags[key] !== true) {
      throw new Error('Use boolean setup options without values.');
    }
  }
  const model = flags.model ?? (flags.credits !== undefined ? 'credits' : 'once');
  if (model !== 'once' && model !== 'subscription' && model !== 'credits') {
    throw new Error('Choose --model once, subscription or credits.');
  }
  const name = flags.name ?? (model === 'credits' ? 'Credit pack' : 'Pro');
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[\x00-\x1f\x7f]/.test(name)) {
    throw new Error('Use a product name of 1–100 printable characters.');
  }
  const plan: Plan = { model, name: name.trim() };
  if (model === 'credits') {
    const amount = flags.credits ?? '500';
    if (typeof amount !== 'string' || !/^[1-9]\d*$/.test(amount) || !Number.isSafeInteger(Number(amount))) {
      throw new Error('Use a positive whole number for --credits.');
    }
    plan.credits = Number(amount);
  } else if (flags.credits !== undefined) throw new Error('--credits requires the credits model.');
  if (flags.price !== undefined) {
    if (typeof flags.price !== 'string' || !/^\d{1,8}(\.\d{1,2})?$/.test(flags.price) || !Number(flags.price)) {
      throw new Error('Use a positive USD price with up to two decimal places.');
    }
    plan.priceLabel = '$' + Number(flags.price).toFixed(2) + (model === 'subscription' ? ' / month' : '');
  }
  return plan;
}

// Inspect every component before reading or writing a destination. Avoid following
// symlinks, including dangling links, or treating a user file as a directory.
function inspect(dir: string, file: GeneratedFile) {
  let target = dir;
  for (const part of file.path.split('/')) {
    target = path.join(target, part);
    const stat = fs.lstatSync(target, { throwIfNoEntry: false });
    if (!stat) return 'create';
    if (target === path.join(dir, file.path)) {
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== Buffer.byteLength(file.content)) return 'conflict';
      return fs.readFileSync(target, 'utf8') === file.content ? 'keep' : 'conflict';
    }
    if (!stat.isDirectory()) return 'conflict';
  }
  return 'conflict';
}

function writeFiles(dir: string, files: GeneratedFile[]) {
  const written: string[] = [];
  try {
    for (const file of files) {
      const target = path.join(dir, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const fd = fs.openSync(target, 'wx');
      written.push(target);
      try {
        fs.writeFileSync(fd, file.content);
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch (error) {
    for (const file of written.reverse()) fs.rmSync(file, { force: true });
    throw error;
  }
}

function nextSteps(project: Project, stack: Stack) {
  const install = installCommand(project.packageManager).join(' ') + '@^3.28.0';
  const next = [
    'Open pocketsflow/preview.html locally. The price and buyer are illustrative.',
    'Use pocketsflow >=3.28.0 in the app. With approval: ' + install,
    'Run node pocketsflow/verify.cjs to repeat the offline SDK checks.',
  ];
  if (project.framework === 'express')
    next.push('Mount pocketsflowRouter from pocketsflow/router before express.json().');
  if (project.framework === 'node')
    next.push('Mount pocketsflow/router on a Node HTTP server. Never import it in browser code.');
  next.push(
    stack.clerk
      ? 'Check Clerk middleware covers pricing and checkout. Allow signed webhooks through.'
      : 'Implement buyer in pocketsflow/payments with the authenticated server session.'
  );
  next.push(
    stack.postgres
      ? 'Review pocketsflow/schema.sql and apply it to the app database. Check DATABASE_URL and pg types.'
      : 'Implement apply in pocketsflow/payments with a durable transaction for event IDs, state and fulfillment.'
  );
  next.push(
    'Check the product and buyer mapping before enabling ready. A developer can run npx pocketsflow connect --product <id> for a test account.',
    'Check the hosted checkout and signed endpoint before going live. Local verification uses fixtures only.'
  );
  return next;
}

export async function setup(flags: Flags, positional: string[]): Promise<number> {
  const json = !!flags.json;
  function report(data: Record<string, unknown>, lines: string[], code: number) {
    process.stdout.write(
      (json ? JSON.stringify({ schemaVersion: 1, hostedCheckoutTested: false, ...data }) : lines.join('\n')) + '\n'
    );
    return code;
  }
  try {
    if (positional.length) throw new Error('Run setup in the application folder. Use setup --help for options.');
    const plan = getPlan(flags);
    const dir = process.cwd();
    if (!fs.lstatSync(path.join(dir, 'package.json'), { throwIfNoEntry: false })?.isFile()) {
      throw new Error("No package.json here. Run this in your app's folder.");
    }
    const project = detectProject(dir);
    if (!project) throw new Error('Cannot read this app’s package.json.');
    if (
      project.framework === 'node' &&
      (readPackageJson(dir)?.workspaces || fs.existsSync(path.join(dir, 'pnpm-workspace.yaml')))
    ) {
      throw new Error('Workspace root found. Run setup in the specific application package.');
    }
    const stack = detectStack(project);
    const fixture = path.join(__dirname, '..', 'templates', 'verify.cjs');
    const files = agentFiles(project, stack, plan, fs.readFileSync(fixture, 'utf8'));
    const next = nextSteps(project, stack);
    files.push({
      path: 'pocketsflow/README.md',
      content: [
        '# Pocketsflow setup',
        '',
        ...next.map((s, i) => i + 1 + '. ' + s),
        '',
        '## Server configuration',
        '',
        'Use POCKETSFLOW_API_KEY, POCKETSFLOW_PRODUCT_ID, POCKETSFLOW_WEBHOOK_SECRET and POCKETSFLOW_ORIGIN on the server only.',
        'Set the origin to your trusted HTTPS origin without a trailing slash. Loopback HTTP works for development.',
        'Use a single product without variants or one subscription offer. Check the real price and credit quantity.',
        'Keep test and live data separate. Never grant from a redirect. Review account ownership before fulfillment.',
        '',
        '## Routes',
        '',
        ...Object.entries(PAYMENT_PATHS).map(([k, v]) => '- ' + (k === 'pricing' ? 'GET ' : 'POST ') + v),
        '',
        'The preview illustrates the flow. The SDK test uses a mock buyer and memory store. Neither tests your actual adapters.',
        'https://docs.pocketsflow.com/developers/quickstart',
        '',
      ].join('\n'),
    });
    const planned = files.map((file) => ({ path: file.path, action: inspect(dir, file) }));
    const conflicts = planned.filter((f) => f.action === 'conflict').map((f) => f.path);
    // Different extensions and the other Next router can still resolve to the same URL.
    const expected = new Set(files.map((f) => f.path));
    for (const stem of ['payments', 'store', 'router']) {
      if (!files.some((f) => f.path.startsWith('pocketsflow/' + stem + '.'))) continue;
      for (const ext of ['ts', 'js', 'cjs', 'mjs', 'tsx', 'jsx']) {
        const candidate = 'pocketsflow/' + stem + '.' + ext;
        if (!expected.has(candidate) && fs.existsSync(path.join(dir, candidate))) conflicts.push(candidate);
      }
    }
    if (project.framework.startsWith('next-')) {
      for (const root of ['', 'src']) {
        for (const route of Object.keys(PAYMENT_PATHS)) {
          for (const file of [
            `app/api/pocketsflow/${route}/route`,
            `pages/api/pocketsflow/${route}`,
            `pages/api/pocketsflow/${route}/index`,
          ]) {
            for (const ext of ['ts', 'js', 'tsx', 'jsx', 'mjs']) {
              const candidate = path.posix.join(root, file + '.' + ext);
              if (!expected.has(candidate) && fs.existsSync(path.join(dir, candidate))) conflicts.push(candidate);
            }
          }
        }
      }
    }
    const blocked = conflicts.length || (stack.providers.length && !flags.alongside);
    const details = {
      accountSetupPerformed: false,
      requiresReview: true,
      framework: project.framework,
      packageManager: project.packageManager,
      typescript: project.typescript,
      sdkDeclared: project.hasSdk,
      ...stack,
      plan,
      routes: PAYMENT_PATHS,
      files: planned,
      next,
    };
    if (blocked) {
      const error = conflicts.length
        ? 'Existing or unsafe paths: ' + conflicts.join(', ')
        : 'Payment dependency detected: ' +
          stack.providers.join(', ') +
          '. Review existing billing before using --alongside.';
      return report({ status: 'blocked', error, conflicts, ...details }, [error, 'No changes made.'], 2);
    }

    // Only run our packaged fixtures, never code in the target application.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const verify = require(fixture) as (plan: Plan) => Promise<string[]>;
    const checks = await verify(plan);
    if (!flags['dry-run'])
      writeFiles(
        dir,
        files.filter((_, i) => planned[i].action === 'create')
      );
    const status = flags['dry-run'] ? 'planned' : 'scaffolded';
    return report(
      { status, ...details, checks },
      [
        `Pocketsflow · ${project.framework} · ${project.packageManager} · ${plan.model}`,
        'Auth: ' +
          (stack.auth.join(', ') || 'custom or unknown') +
          ' · Database: ' +
          (stack.database.join(', ') || 'custom or unknown'),
        ...planned.map((f) => '  ' + f.action + ' ' + f.path),
        'Local SDK checks passed: ' + checks.join(', '),
        ...(flags['dry-run'] ? ['Dry run. No changes made.'] : next),
      ],
      0
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Local setup failed.';
    return report({ status: 'error', error: message }, [message], 1);
  }
}
