import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pocketsflow } from '../client';
import { signInWithBrowser } from './auth';
import { detectProject, addToGitignore, loadEnv, upsertEnv } from './project';
import { localWebhookSecret } from './events';
import { fail, info, interactive, ok } from './ui';

function regular(file: string) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  return !stat || (stat.isFile() && stat.nlink === 1);
}

/** User-initiated test account handoff. Never called by setup. */
export async function connect(flags: Record<string, string | boolean>, args: string[]) {
  const product = flags.product;
  if (
    !interactive() ||
    args.length ||
    Object.keys(flags).length !== 1 ||
    typeof product !== 'string' ||
    !/^[\w-]+$/.test(product)
  ) {
    fail('Run npx pocketsflow connect --product <test product or offer ID> in an interactive terminal.');
    return 1;
  }
  return linkTestProduct(process.cwd(), product, signInWithBrowser);
}

export async function linkTestProduct(dir: string, product: string, signIn: typeof signInWithBrowser) {
  const project = detectProject(dir);
  const folder = path.join(dir, 'pocketsflow');
  const planPath = path.join(folder, 'plan.json');
  if (
    !project ||
    !fs.lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() ||
    !regular(planPath) ||
    !fs.existsSync(planPath)
  ) {
    fail('Run pocketsflow setup first.');
    return 1;
  }
  const { model, credits } = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  if (
    !['once', 'subscription', 'credits'].includes(model) ||
    (model === 'credits' && (!Number.isSafeInteger(credits) || credits <= 0))
  ) {
    throw new Error('Invalid payment plan.');
  }
  const file = path.join(dir, project.envFile);
  if (![file, path.join(dir, '.env'), path.join(dir, '.gitignore')].every(regular)) {
    fail('Use regular project configuration files.');
    return 1;
  }
  // Check again after browser approval in case the user staged files while signing in.
  const untracked = () => {
    const result = spawnSync('git', ['ls-files', '--', project.envFile], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, LC_ALL: 'C' },
    });
    return result.status === 0 ? !result.stdout.trim() : result.stderr?.includes('not a git repository');
  };
  if (!untracked()) {
    fail('Could not confirm an untracked settings file. Configure test credentials manually.');
    return 1;
  }
  const env = loadEnv(project);
  if (
    env.POCKETSFLOW_API_KEY ||
    env.POCKETSFLOW_WEBHOOK_SECRET ||
    env.POCKETSFLOW_PRODUCT_ID ||
    env.POCKETSFLOW_API_URL
  ) {
    fail(
      'Existing payment settings found. Keep the current integration and review the test configuration manually.'
    );
    return 1;
  }
  const result = await signIn({
    apiUrl: 'https://api.pocketsflow.com',
    mode: 'test',
    onOpen: (url) => info('Approve the test connection in your browser: ' + url),
  });
  if (result.mode !== 'test' || !/^pk_test_[a-zA-Z0-9]+$/.test(result.apiKey)) {
    fail('Expected a test key. No settings saved.');
    return 1;
  }
  const client = new Pocketsflow({ apiKey: result.apiKey });
  const item =
    model === 'subscription' ? await client.subscriptionOffers.get(product) : await client.products.get(product);
  if (
    item._id !== product ||
    item.testMode !== true ||
    (model === 'once' && 'creditPack' in item && item.creditPack?.enabled) ||
    (model === 'credits' &&
      (!('creditPack' in item) || !item.creditPack?.enabled || item.creditPack.credits !== credits))
  ) {
    fail('Check that the test product matches the local offer and credit quantity. No settings saved.');
    return 1;
  }
  // Browser approval can take minutes. Recheck before persisting anything.
  if (
    ![file, path.join(dir, '.env'), path.join(dir, '.gitignore')].every(regular) ||
    !untracked() ||
    JSON.stringify(loadEnv(project)) !== JSON.stringify(env)
  ) {
    fail('Configuration changed during sign-in. No settings saved.');
    return 1;
  }
  const ignored = spawnSync('git', ['check-ignore', '-q', '--', project.envFile], { cwd: dir });
  if (ignored.status !== 0) addToGitignore(dir, project.envFile);
  if (fs.existsSync(file)) fs.chmodSync(file, 0o600);
  upsertEnv(
    file,
    {
      POCKETSFLOW_API_KEY: result.apiKey,
      POCKETSFLOW_PRODUCT_ID: product,
      POCKETSFLOW_WEBHOOK_SECRET: localWebhookSecret(),
      POCKETSFLOW_ORIGIN: env.POCKETSFLOW_ORIGIN || 'http://localhost:' + project.devPort,
    },
    'Pocketsflow test connection'
  );
  ok('Test connection saved in ' + project.envFile + '. No products or webhooks created.');
  info('Review pocketsflow/README.md. Register a test webhook before checking hosted fulfillment.');
  return 0;
}
