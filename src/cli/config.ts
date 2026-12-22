/**
 * The account this computer is signed in to: one key per mode, in
 * ~/.config/pocketsflow/config.json, readable by its owner only.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Pocketsflow } from '../client';
import type { User } from '../types';
import { loadEnv, detectProject } from './project';

export type Mode = 'test' | 'live';
export type Flags = Record<string, string | boolean>;

export interface Account {
  apiKey: string;
  email?: string;
  name?: string;
  /** Only when it is not the default API. */
  apiUrl?: string;
}
export interface Config {
  mode?: Mode;
  test?: Account;
  live?: Account;
}

export const DEFAULT_API_URL = 'https://api.pocketsflow.com';
export const KEY_PATTERN = /^pk_(test|live)_[A-Za-z0-9]+$/;

export const str = (value: string | boolean | undefined): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

export const keyMode = (key: string): Mode => (key.startsWith('pk_test_') ? 'test' : 'live');

export function configPath(): string {
  const env = process.env;
  const root =
    env.XDG_CONFIG_HOME ||
    (process.platform === 'win32' && env.APPDATA ? env.APPDATA : path.join(os.homedir(), '.config'));
  return path.join(root, 'pocketsflow', 'config.json');
}

export function readConfig(): Config {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    const account = (value: any): Account | undefined =>
      value && typeof value.apiKey === 'string' && KEY_PATTERN.test(value.apiKey) ? value : undefined;
    return { mode: raw.mode === 'test' ? 'test' : raw.mode === 'live' ? 'live' : undefined, test: account(raw.test), live: account(raw.live) };
  } catch {
    return {};
  }
}

export function writeConfig(config: Config): void {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  // A new file each time, moved into place: never half written, and never
  // readable by others even if an older one was.
  const next = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(next, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(next, file);
}

export function removeConfig(): void {
  fs.rmSync(configPath(), { force: true });
}

/** The API address, without a trailing slash. Keys only ever go over https (or to this computer). */
export function checkApiUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`"${value}" is not an API address.`);
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('The API address must start with https://');
  }
  return value.replace(/\/+$/, '');
}

/** The dashboard that goes with an API host (api.x → app.x). */
export function dashboardUrl(apiUrl: string): string {
  try {
    const url = new URL(apiUrl);
    if (url.hostname.startsWith('api.')) return `https://app.${url.hostname.slice(4)}`;
  } catch {
    // fall through
  }
  return 'https://app.pocketsflow.com';
}

export interface Session {
  client: Pocketsflow;
  apiKey: string;
  apiUrl: string;
  mode: Mode;
  /** Where the key came from, for the error when it does not work. */
  source: string;
}

export class NotSignedIn extends Error {}

const wantedMode = (flags: Flags): Mode | undefined => (flags.live ? 'live' : flags.test ? 'test' : undefined);

/**
 * The key a command uses: --key, then POCKETSFLOW_API_KEY in the shell, then
 * the saved sign-in, then the app's env file. --live / --test pick between
 * the two saved keys and never fall back to the other mode.
 */
export function openSession(flags: Flags): Session {
  const want = wantedMode(flags);
  const config = readConfig();
  const project = detectProject(process.cwd());
  const env = project ? loadEnv(project) : {};
  const mode = want ?? config.mode ?? (config.live ? 'live' : 'test');
  const saved = config[mode];

  const candidates: Array<{ key?: string; url?: string; source: string }> = [
    { key: str(flags.key), source: '--key' },
    { key: process.env.POCKETSFLOW_API_KEY, source: 'POCKETSFLOW_API_KEY' },
    { key: saved?.apiKey, url: saved?.apiUrl, source: 'your sign-in' },
    { key: env.POCKETSFLOW_API_KEY, url: env.POCKETSFLOW_API_URL, source: project?.envFile ?? '.env' },
  ];
  const usable = (key?: string) => !!key && KEY_PATTERN.test(key) && (!want || keyMode(key) === want);
  if (str(flags.key) && !KEY_PATTERN.test(str(flags.key)!)) {
    throw new Error('That is not a Pocketsflow API key (pk_test_… or pk_live_…).');
  }
  const found = candidates.find((candidate) => usable(candidate.key));
  if (!found?.key) {
    throw new NotSignedIn(want ? `No ${want} key. Run: npx pocketsflow login --${want}` : 'Not signed in. Run: npx pocketsflow login');
  }
  const apiUrl = checkApiUrl(str(flags['api-url']) ?? process.env.POCKETSFLOW_API_URL ?? found.url ?? DEFAULT_API_URL);
  return {
    client: new Pocketsflow({ apiKey: found.key, baseUrl: apiUrl }),
    apiKey: found.key,
    apiUrl,
    mode: keyMode(found.key),
    source: found.source,
  };
}

export const accountName = (user: Pick<User, 'creatorName' | 'name' | 'email'>): string =>
  user.creatorName || user.name || user.email;
