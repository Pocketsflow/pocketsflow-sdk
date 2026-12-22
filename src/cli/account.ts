/** login, logout and whoami. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pocketsflow } from '../client';
import type { User } from '../types';
import { browserSignInAvailable, signInWithBrowser } from './auth';
import {
  DEFAULT_API_URL,
  type Flags,
  KEY_PATTERN,
  type Mode,
  accountName,
  checkApiUrl,
  configPath,
  dashboardUrl,
  keyMode,
  openSession,
  readConfig,
  removeConfig,
  str,
  writeConfig,
} from './config';
import { isGitIgnored, isUntracked } from './project';
import { ask, c, clean, gap, info, interactive, intro, maskKey, note, ok, outro, select, spin, text } from './ui';

/** Gets a key through the browser, or by pasting one where that is not available. */
export async function getKey(apiUrl: string, mode: Mode, name = 'Sign in'): Promise<string> {
  const browser = await browserSignInAvailable(apiUrl);
  const how = browser
    ? await select(name, [
        { label: 'With your browser', value: 'browser', hint: 'recommended' },
        { label: 'Paste an API key', value: 'paste' },
      ])
    : 'paste';
  if (how === 'browser') {
    let link = '';
    const waiting = signInWithBrowser({
      apiUrl,
      mode,
      onOpen: (url) => {
        link = url;
        info('Opening your browser. If it does not open, use this link:');
        // On one line even when it wraps, so it can be copied whole.
        text(c.accent(link));
      },
    });
    const result = await spin('Waiting for you to allow access in the browser', () => waiting, 'Access allowed');
    return result.apiKey;
  }
  info(`Create a ${mode} key at ${dashboardUrl(apiUrl)}/developers/api-keys/add`);
  gap();
  return ask('API key', {
    secret: true,
    validate: (value) =>
      !KEY_PATTERN.test(value)
        ? 'Paste a key that starts with pk_test_ or pk_live_'
        : keyMode(value) !== mode
          ? `That is a ${keyMode(value)} key. Paste one that starts with pk_${mode}_`
          : null,
  });
}

/** Signs this computer in and saves the key. */
export async function signIn(flags: Flags): Promise<{ user: User; mode: Mode }> {
  const apiUrl = checkApiUrl(str(flags['api-url']) ?? process.env.POCKETSFLOW_API_URL ?? DEFAULT_API_URL);
  let apiKey = str(flags.key);
  if (apiKey && !KEY_PATTERN.test(apiKey)) throw new Error('That is not a Pocketsflow API key (pk_test_… or pk_live_…).');
  if (!apiKey) {
    if (!interactive()) throw new Error('No terminal to sign in from. Pass --key pk_…, or set POCKETSFLOW_API_KEY.');
    const mode: Mode = flags.live
      ? 'live'
      : flags.test
        ? 'test'
        : await select<Mode>('Which side of your account?', [
            { label: 'Live', value: 'live', hint: 'your real sales and products' },
            { label: 'Test', value: 'test', hint: 'practice data, no card is ever charged' },
          ]);
    apiKey = await getKey(apiUrl, mode, 'How do you want to sign in?');
  }
  const client = new Pocketsflow({ apiKey, baseUrl: apiUrl });
  const user = await spin('Checking your account', () => client.users.me(), (me) => `Signed in as ${clean(me.email)}`);
  const mode = keyMode(apiKey);
  writeConfig({
    ...readConfig(),
    mode,
    [mode]: {
      apiKey,
      email: user.email,
      name: accountName(user),
      ...(apiUrl === DEFAULT_API_URL ? {} : { apiUrl }),
    },
  });
  return { user, mode };
}

/** Puts the key in an app that is waiting for one: `POCKETSFLOW_API_KEY=` left empty in its .env. */
export function fillEnv(dir: string, apiKey: string): boolean {
  const file = path.join(dir, '.env');
  if (!fs.existsSync(file) || !isGitIgnored(dir, '.env') || !isUntracked(dir, '.env')) return false;
  const before = fs.readFileSync(file, 'utf8');
  const after = before.replace(/^POCKETSFLOW_API_KEY=[ \t]*$/m, `POCKETSFLOW_API_KEY=${apiKey}`);
  if (after === before) return false;
  fs.writeFileSync(file, after);
  return true;
}

export async function login(flags: Flags): Promise<number> {
  intro('pocketsflow login');
  const { user, mode } = await signIn(flags);
  if (mode === 'test' && fillEnv(process.cwd(), readConfig().test!.apiKey)) ok('.env', 'your test key is in it');
  note('Next steps', [
    `${c.accent('npx pocketsflow')}         ${c.dim('# everything, in one menu')}`,
    `${c.accent('npx pocketsflow flowy')}   ${c.dim('# ask, or have it do the work')}`,
    `${c.accent('npx pocketsflow link')}    ${c.dim('# get a link to share')}`,
  ]);
  outro(`${clean(accountName(user))}, you're in ${mode} mode.`);
  return 0;
}

export function logout(): number {
  const config = readConfig();
  if (!config.test && !config.live) {
    info('You are not signed in on this computer.');
    return 0;
  }
  removeConfig();
  ok('Signed out', configPath());
  const url = dashboardUrl((config.live ?? config.test)?.apiUrl ?? DEFAULT_API_URL);
  info(`The key still works elsewhere. To switch it off, delete "Pocketsflow CLI" at ${url}/developers/api-keys`);
  return 0;
}

export async function whoami(flags: Flags): Promise<number> {
  const session = openSession(flags);
  if (flags.json) {
    const user = await session.client.users.me();
    process.stdout.write(
      `${JSON.stringify({ email: user.email, name: accountName(user), subdomain: user.subdomain ?? null, currency: user.currency, mode: session.mode, canSell: user.canSell ?? null }, null, 2)}\n`
    );
    return 0;
  }
  intro('pocketsflow whoami');
  const user = await spin('Reading your account', () => session.client.users.me(), (me) => c.bold(clean(accountName(me))));
  text(`${clean(user.email)}`);
  text(`${session.mode} mode  ${c.dim(`${maskKey(session.apiKey)} from ${session.source}`)}`);
  if (user.subdomain) text(c.accent(`https://${clean(user.subdomain)}.pocketsflow.com`));
  gap();
  outro('Ready.');
  return 0;
}
