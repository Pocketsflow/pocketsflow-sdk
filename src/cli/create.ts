/**
 * `pocketsflow create [folder]`: a new app that already sells. Next.js with
 * sign-in (Better Auth), a landing page, the app behind it and payments for
 * the products described in the questions. The starter ships inside the
 * package (templates/starter), so it matches the CLI's version.
 */
import { spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getKey } from './account';
import { type Catalog, TAGLINE, askProducts, describe, displayName, productFromFlags, productsFromJson, sellType } from './catalog';
import { DEFAULT_API_URL, type Flags, KEY_PATTERN, checkApiUrl, keyMode, readConfig, str } from './config';
import { localWebhookSecret } from './events';
import { type PackageManager, runCommand } from './project';
import { ask, c, clean, confirm, fail, info, interactive, intro, maskKey, note, ok, outro, select, spin, warn, wrap } from './ui';

/** npm leaves .gitignore files out of packages, so the app's is written here. */
const GITIGNORE = 'node_modules\n.next\n.data\n.env\n.env.local\nnext-env.d.ts\n*.tsbuildinfo\n';

/** Built-in SQLite, and .env files read by Node itself. */
const NODE = [22, 16];
export const nodeIsOld = (version = process.versions.node): boolean => {
  const [major, minor] = version.split('.').map(Number);
  return major < NODE[0] || (major === NODE[0] && minor < NODE[1]);
};

/** The package manager that ran us (npx, pnpm dlx, yarn dlx, bunx). */
export function callerPackageManager(agent = process.env.npm_config_user_agent ?? ''): PackageManager {
  const name = agent.split('/')[0];
  return name === 'pnpm' || name === 'yarn' || name === 'bun' ? name : 'npm';
}

const folderProblem = (value: string): string | null => {
  const name = path.basename(path.resolve(value));
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) return 'Use letters, numbers, dots and dashes';
  const stat = fs.statSync(path.resolve(value), { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) return `${name} is a file`;
  if (stat && fs.readdirSync(path.resolve(value)).some((file) => file !== '.git')) return `${name} is not empty. Pick another name`;
  return null;
};

/** Copies the starter and makes it this person's app. */
export function scaffold(dir: string, catalog: Catalog, options: { agents: boolean; version: string; pm?: PackageManager }): void {
  const source = path.join(__dirname, '..', 'templates', 'starter');
  if (!fs.existsSync(source)) throw new Error('This copy of the CLI has no starter. Update it: npx pocketsflow@latest create');
  fs.mkdirSync(dir, { recursive: true });
  const skip = new Set(['node_modules', '.next', '.data', '.env', '.gitignore', 'next-env.d.ts', ...(options.agents ? [] : ['AGENTS.md'])]);
  fs.cpSync(source, dir, { recursive: true, filter: (from) => from === source || !skip.has(path.basename(from)) });
  fs.writeFileSync(path.join(dir, '.gitignore'), GITIGNORE);
  fs.writeFileSync(path.join(dir, 'pocketsflow.json'), `${JSON.stringify(catalog, null, 2)}\n`);
  // pnpm stops at build scripts nobody approved. The app works without this one.
  if (options.pm === 'pnpm') fs.writeFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'allowBuilds:\n  sharp: false\nignoredBuiltDependencies:\n  - sharp\n');

  const readme = path.join(dir, 'README.md');
  fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace('{{name}}', () => catalog.name));
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  pkg.name = path.basename(dir).toLowerCase();
  if (/^\d+\.\d+\.\d+/.test(options.version)) pkg.dependencies.pocketsflow = `^${options.version}`;
  fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
}

/** The app's .env: the key when there is one, and its own secrets. */
export function envFile(apiKey?: string, apiUrl = DEFAULT_API_URL): string {
  return [
    '# Your test key. Test payments never charge a card.',
    `POCKETSFLOW_API_KEY=${apiKey ?? ''}`,
    ...(apiUrl === DEFAULT_API_URL ? [] : [`POCKETSFLOW_API_URL=${apiUrl}`]),
    '',
    '# Signs payment events on this computer. Your deployed app gets its own: npx pocketsflow webhook https://…',
    `POCKETSFLOW_WEBHOOK_SECRET=${localWebhookSecret()}`,
    '',
    '# Where the app runs. Buyers come back here after paying.',
    'APP_URL=http://localhost:3000',
    '',
    '# Signs the sessions. Use another one for your deployed app.',
    `BETTER_AUTH_SECRET=${crypto.randomBytes(32).toString('hex')}`,
    '',
    '# Empty: a SQLite file in .data. For a deployed app: postgres://…',
    'DATABASE_URL=',
    '',
    '# Each pair adds a button to the sign-in page.',
    'GOOGLE_CLIENT_ID=',
    'GOOGLE_CLIENT_SECRET=',
    'GITHUB_CLIENT_ID=',
    'GITHUB_CLIENT_SECRET=',
    '',
    '# Sends the "Forgot it?" emails. Without it they are printed in the terminal.',
    'RESEND_API_KEY=',
    'EMAIL_FROM=',
    '',
  ].join('\n');
}

const run = (cmd: string, args: string[], cwd: string) =>
  spawnSync(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8', shell: process.platform === 'win32' });

/** The same without blocking, so the spinner turns. */
async function runQuietly(cmd: string, args: string[], cwd: string): Promise<string | null> {
  const { spawn } = await import('node:child_process');
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: 'pipe', shell: process.platform === 'win32' });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (error) => resolve(error.message));
    child.on('close', (code) => resolve(code === 0 ? null : out.trim().split('\n').slice(-3).map(clean).join('\n') || `${cmd} exited with ${code}`));
  });
}

/** Names what was made. The setup script wrote the account's currency to the file. */
function created(dir: string): string {
  const { products, currency } = JSON.parse(fs.readFileSync(path.join(dir, 'pocketsflow.json'), 'utf8')) as Catalog;
  if (products.length > 2) return `Created ${products.length} products ${c.dim('in test mode')}`;
  return `Created ${products.map((p) => `${clean(p.name)} ${c.dim(`(${describe(p, currency)})`)}`).join(', ')}`;
}

export async function create(flags: Flags, folder: string | undefined, version: string): Promise<number> {
  const auto = !!flags.yes || !interactive();
  if (auto && !folder) {
    fail('Name the folder: npx pocketsflow create my-app --yes');
    return 1;
  }
  if (nodeIsOld()) {
    fail(`The app needs Node ${NODE.join('.')} or newer, and this is ${process.versions.node}. Get it at https://nodejs.org`);
    return 1;
  }
  if (folder) {
    const problem = folderProblem(folder);
    if (problem) {
      fail(problem);
      return 1;
    }
  }
  const apiUrl = checkApiUrl(str(flags['api-url']) ?? process.env.POCKETSFLOW_API_URL ?? DEFAULT_API_URL);
  // Flags are checked before the first question.
  const sells = sellType(flags);
  const json = str(flags.products);
  const described = ['name', 'price', 'yearly', 'billing', 'trial', 'credits', 'devices', 'features'].some((name) => flags[name] !== undefined);
  const given = json ? productsFromJson(json) : described || (auto && sells) ? [productFromFlags(flags, sells ?? 'subscription')] : undefined;

  intro('pocketsflow create');
  const target = folder ?? (await ask('Name your app', { default: 'my-app', validate: folderProblem }));
  const dir = path.resolve(target);
  const tagline = str(flags.tagline) ?? (auto ? TAGLINE : await ask('What does it do, in one line?', { default: TAGLINE, validate: (v) => (v.length > 120 ? 'Keep it under 120 letters' : null) }));
  const products = given ?? (auto ? [productFromFlags(flags, 'subscription')] : await askProducts(sells));
  const catalog: Catalog = { name: displayName(path.basename(dir)), tagline, currency: 'USD', products };

  // The account comes before the files: leaving here leaves nothing behind.
  let apiKey = str(flags.key) ?? process.env.POCKETSFLOW_API_KEY;
  if (apiKey && (!KEY_PATTERN.test(apiKey) || keyMode(apiKey) !== 'test')) {
    if (flags.key) throw new Error('Start with a test key (pk_test_…). Test payments never charge a card.');
    apiKey = undefined;
  }
  const saved = readConfig().test;
  const savedFits = saved && (saved.apiUrl ?? DEFAULT_API_URL) === apiUrl;
  if (!apiKey && !auto) {
    const account = await select('Connect your account?', [
      ...(savedFits ? [{ label: 'Use my sign-in', value: 'saved', hint: `${saved.email ?? maskKey(saved.apiKey)}, test mode` }] : []),
      { label: savedFits ? 'Sign in again' : 'Sign in', value: 'signin', hint: 'free, takes a minute' },
      { label: 'Later', value: 'later', hint: 'add the key to .env yourself' },
    ]);
    if (account === 'saved') apiKey = saved!.apiKey;
    if (account === 'signin') apiKey = await getKey(apiUrl, 'test', 'How do you want to sign in?');
  } else if (!apiKey && savedFits) apiKey = saved.apiKey;

  const agents = flags.agents === undefined ? auto || (await confirm('Add AGENTS.md for AI agents?')) : !!flags.agents;
  const hasGit = !run('git', ['--version'], process.cwd()).error;
  const git = !hasGit || flags.git === false ? false : auto || (await confirm('Start a git repository?'));

  const pm = callerPackageManager();
  scaffold(dir, catalog, { agents, version, pm });
  fs.writeFileSync(path.join(dir, '.env'), envFile(apiKey, apiUrl), { mode: 0o600 });
  await spin('Writing the files', async () => undefined, `Created ${c.accent(path.basename(dir))} ${c.dim('with sign-in, a landing page, your app and payments')}`);

  let installed = false;
  if (flags.install !== false) {
    const problem = await spin(
      `Installing packages with ${pm}`,
      () => runQuietly(pm, ['install'], dir),
      (p) => (p ? '' : `Installed packages ${c.dim(`with ${pm}`)}`)
    );
    installed = !problem;
    if (problem) {
      warn(`Could not install the packages. Run ${pm} install in the folder.`);
      for (const line of problem.split('\n').flatMap((l) => wrap(l))) info(line);
    }
  }
  let ready = false;
  if (apiKey && installed) {
    const problem = await spin(
      products.length === 1 ? 'Creating the product in your account' : 'Creating the products in your account',
      () => runQuietly(process.execPath, ['scripts/setup.mjs'], dir),
      (p) => (p ? '' : created(dir))
    );
    ready = !problem;
    if (problem) {
      warn(`Your products are not there yet. Run ${runCommand(pm, 'setup')} to try again.`);
      for (const line of problem.split('\n').flatMap((l) => wrap(l))) info(line);
    }
  }
  if (git && !fs.existsSync(path.join(dir, '.git'))) {
    const made = run('git', ['init', '-q'], dir).status === 0 && run('git', ['add', '-A'], dir).status === 0;
    if (made) await spin('git', async () => undefined, 'Started a git repository');
  }

  const here = path.relative(process.cwd(), dir) || '.';
  const steps: Array<[string, string]> = [];
  if (here !== '.') steps.push([`cd ${/\s/.test(here) ? `"${here}"` : here}`, '']);
  if (!installed) steps.push([`${pm} install`, '']);
  if (!apiKey) steps.push(['npx pocketsflow login --test', 'connects this app']);
  if (!ready) steps.push([runCommand(pm, 'setup'), 'creates the products']);
  steps.push([runCommand(pm, 'dev'), 'open localhost:3000, sign up and buy']);
  const size = Math.max(...steps.map(([command]) => command.length));
  note('Next steps', steps.map(([command, why]) => `${c.accent(command)}${why ? `${' '.repeat(size - command.length + 2)}${c.dim(`# ${why}`)}` : ''}`));
  if (!interactive()) ok(`Created ${dir}`);
  outro(ready ? 'Ready. Pay with 4242 4242 4242 4242.' : 'Almost there. Run the steps above.');
  return 0;
}
