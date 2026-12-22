/** Bare `pocketsflow`: the whole CLI as one menu, until you leave it. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { type Flags, type Mode, readConfig, writeConfig } from './config';
import { Cancelled, type Choice, clean, endRail, fail, interactive, intro, outro, select } from './ui';

type Run = (command: string, positional: string[], flags: Flags) => Promise<number>;
type Pick = [command: string, ...args: string[]];

export async function home(run: Run): Promise<number> {
  while (interactive()) {
    const config = readConfig();
    const mode: Mode = config.mode ?? (config.live ? 'live' : 'test');
    const account = config[mode];
    const app = fs.existsSync(path.join(process.cwd(), 'package.json'));

    const build: Choice<Pick>[] = [
      ...(app ? [{ label: 'Add payments to this app', value: ['init'] as Pick, hint: path.basename(process.cwd()) }] : []),
      { label: 'Create a new app', value: ['create'], hint: 'sign-in, landing page and payments, ready' },
    ];
    const choices: Choice<Pick | null>[] = account
      ? [
          { label: 'Ask Flowy', value: ['flowy'], hint: 'it answers, and does the work' },
          { label: 'Stats', value: ['stats'], hint: 'visits, checkouts, sales' },
          { label: 'Orders', value: ['orders'], hint: 'your latest ones' },
          { label: 'Products', value: ['products'], hint: 'everything you sell' },
          { label: 'New product', value: ['products', 'create'], hint: 'a name and a price' },
          { label: 'Payment link', value: ['link'], hint: 'ready to share' },
          { label: 'Balance', value: ['balance'], hint: 'what you can withdraw' },
          ...build,
          ...(app ? [{ label: 'Listen for payments', value: ['listen'] as Pick, hint: 'real events on localhost' }] : []),
          { label: 'Top up Flowy tokens', value: ['topup'] },
          { label: mode === 'live' ? 'Switch to test mode' : 'Switch to live mode', value: ['login', mode === 'live' ? 'test' : 'live'] },
          { label: 'Open the dashboard', value: ['open'] },
          { label: 'Sign out', value: ['logout'] },
          { label: 'Leave', value: null },
        ]
      : [
          { label: 'Sign in', value: ['login'], hint: 'free, with your browser' },
          ...build,
          { label: 'Read the docs', value: ['open', 'docs'] },
          { label: 'Leave', value: null },
        ];

    intro('pocketsflow', account ? `${clean(account.name ?? account.email ?? 'Signed in')} · ${mode} mode` : undefined);
    let picked: Pick | null;
    try {
      picked = await select('What do you want to do?', choices);
    } catch (error) {
      if (!(error instanceof Cancelled)) throw error;
      picked = null;
    }
    if (!picked) {
      outro('See you soon.');
      return 0;
    }
    const [command, ...rest] = picked;
    // Switching sides asks for a sign-in only when there is no key for it yet.
    const flags: Flags = command === 'login' && rest[0] ? { [rest.shift()!]: true } : {};
    // The menu's rail ends here; the command draws its own.
    endRail(null);
    try {
      if (command === 'login' && flags[mode === 'live' ? 'test' : 'live'] && switchTo(mode === 'live' ? 'test' : 'live')) continue;
      await run(command, rest, flags);
    } catch (error) {
      if (error instanceof Cancelled) endRail('Back to the menu.');
      else {
        fail(clean(error instanceof Error ? error.message : String(error)));
        endRail();
      }
    }
  }
  return 0;
}

function switchTo(mode: Mode): boolean {
  const config = readConfig();
  if (!config[mode]) return false;
  writeConfig({ ...config, mode });
  return true;
}
