/**
 * What kind of app the CLI is running in, and the small file operations it
 * needs: env files that keep everything they already hold, .gitignore, and
 * installing the SDK with the app's own package manager.
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

export type Framework = 'next-app' | 'next-pages' | 'express' | 'node';
export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

export interface Project {
  dir: string;
  framework: Framework;
  /** `src/` when the app keeps app/ or pages/ there, otherwise ''. */
  srcDir: string;
  typescript: boolean;
  /** package.json "type": "module" (only matters for plain .js files). */
  esm: boolean;
  packageManager: PackageManager;
  /** `.env.local` for Next.js (git-ignored by its template), `.env` otherwise. */
  envFile: string;
  hasSdk: boolean;
  /** Port the dev server listens on by default. */
  devPort: number;
  devCommand: string;
}

export const FRAMEWORK_LABEL: Record<Framework, string> = {
  'next-app': 'Next.js (App Router)',
  'next-pages': 'Next.js (Pages Router)',
  express: 'Express',
  node: 'Node.js',
};

/** Path, from the app root, of the webhook route each framework gets. */
export const WEBHOOK_PATH = '/api/pocketsflow/webhook';
export const CHECKOUT_PATH = '/api/checkout';

export function readPackageJson(dir: string): Record<string, any> | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

const exists = (dir: string, ...parts: string[]) => fs.existsSync(path.join(dir, ...parts));

export function detectProject(dir: string): Project | null {
  const pkg = readPackageJson(dir);
  if (!pkg) return null;
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const typescript = exists(dir, 'tsconfig.json') || 'typescript' in deps;

  let framework: Framework = 'node';
  let srcDir = '';
  if ('next' in deps) {
    // App Router wins when both exist: it's where new routes go.
    if (exists(dir, 'app')) framework = 'next-app';
    else if (exists(dir, 'src', 'app')) [framework, srcDir] = ['next-app', 'src'];
    else if (exists(dir, 'pages')) framework = 'next-pages';
    else if (exists(dir, 'src', 'pages')) [framework, srcDir] = ['next-pages', 'src'];
    else framework = 'next-app';
  } else if ('express' in deps) {
    framework = 'express';
    srcDir = exists(dir, 'src') ? 'src' : '';
  }

  const packageManager = detectPackageManager(dir, pkg);
  const next = framework === 'next-app' || framework === 'next-pages';
  const scripts = pkg.scripts ?? {};
  const script = scripts.dev ? 'dev' : scripts.start ? 'start' : null;
  return {
    dir,
    framework,
    srcDir,
    typescript,
    esm: pkg.type === 'module',
    packageManager,
    envFile: next ? '.env.local' : '.env',
    hasSdk: 'pocketsflow' in deps,
    devPort: 3000,
    devCommand: script ? runCommand(packageManager, script) : 'node .',
  };
}

function detectPackageManager(dir: string, pkg: Record<string, any>): PackageManager {
  const declared = String(pkg.packageManager ?? '').split('@')[0];
  if (declared === 'pnpm' || declared === 'yarn' || declared === 'bun' || declared === 'npm') return declared;
  if (exists(dir, 'pnpm-lock.yaml')) return 'pnpm';
  if (exists(dir, 'yarn.lock')) return 'yarn';
  if (exists(dir, 'bun.lockb') || exists(dir, 'bun.lock')) return 'bun';
  return 'npm';
}

export function runCommand(pm: PackageManager, script: string): string {
  // `pnpm setup` is pnpm's own command.
  return pm === 'npm' || script === 'setup' ? `${pm} run ${script}` : `${pm} ${script}`;
}

export function installCommand(pm: PackageManager): string[] {
  return pm === 'npm' ? ['npm', 'install', 'pocketsflow'] : [pm, 'add', 'pocketsflow'];
}

/** Installs the SDK. Returns null on success, or what went wrong. */
export function installSdk(project: Project): string | null {
  const [cmd, ...args] = installCommand(project.packageManager);
  const result = spawnSync(cmd, args, {
    cwd: project.dir,
    stdio: 'pipe',
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (result.error) return result.error.message;
  if (result.status !== 0) {
    const out = `${result.stderr || ''}${result.stdout || ''}`.trim().split('\n');
    return out.slice(-3).join('\n') || `${cmd} exited with ${result.status}`;
  }
  return null;
}

/** Reads KEY=value lines (quotes stripped). Missing file = empty. */
export function readEnv(file: string): Record<string, string> {
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return {};
  }
  const values: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2];
    const quoted = /^(['"])(.*)\1$/.exec(value);
    if (quoted) value = quoted[2];
    else value = value.replace(/\s+#.*$/, '');
    values[match[1]] = value;
  }
  return values;
}

/** The app's env: its env file, then .env, then the shell (shell wins). */
export function loadEnv(project: Pick<Project, 'dir' | 'envFile'>): Record<string, string> {
  const merged: Record<string, string> = {
    ...readEnv(path.join(project.dir, '.env')),
    ...readEnv(path.join(project.dir, project.envFile)),
  };
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('POCKETSFLOW_') && process.env[key]) merged[key] = process.env[key] as string;
  }
  return merged;
}

/**
 * Sets keys in an env file. Lines already there are changed in place, new
 * ones go at the end under a comment; nothing else in the file moves.
 */
export function upsertEnv(file: string, values: Record<string, string>, comment: string): void {
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    text = '';
  }
  const lines = text ? text.replace(/\r?\n$/, '').split(/\r?\n/) : [];
  const pending = new Map(Object.entries(values));
  for (let i = 0; i < lines.length; i++) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(lines[i]);
    if (match && pending.has(match[1])) {
      lines[i] = `${match[1]}=${pending.get(match[1])}`;
      pending.delete(match[1]);
    }
  }
  if (pending.size) {
    if (lines.length && lines[lines.length - 1].trim() !== '') lines.push('');
    lines.push(`# ${comment}`);
    for (const [key, value] of pending) lines.push(`${key}=${value}`);
  }
  fs.writeFileSync(file, `${lines.join('\n')}\n`, { mode: 0o600 });
}

/** False when git tracks the file, and when git can't say. A folder without git has nothing to leak into. */
export function isUntracked(dir: string, file: string): boolean {
  const result = spawnSync('git', ['ls-files', '--', file], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C' },
  });
  return result.status === 0 ? !result.stdout.trim() : !!result.stderr?.includes('not a git repository');
}

/**
 * True when git would ignore the file: a .gitignore line covering it
 * (`.env.local`, `.env*`, `.env*.local`, `*.local`). A simple check that
 * covers the patterns people use; when unsure the CLI adds the line.
 */
export function isGitIgnored(dir: string, file: string): boolean {
  let text = '';
  try {
    text = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
  } catch {
    return false;
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\//, ''))
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('!'))
    .some((pattern) => globToRegExp(pattern).test(file));
}

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

export function addToGitignore(dir: string, file: string): void {
  const target = path.join(dir, '.gitignore');
  let text = '';
  try {
    text = fs.readFileSync(target, 'utf8');
  } catch {
    text = '';
  }
  const prefix = text && !text.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(target, `${text}${prefix}${file}\n`);
}

/** Writes a file unless it exists. Returns whether it was written. */
export function writeNew(file: string, content: string): boolean {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}
