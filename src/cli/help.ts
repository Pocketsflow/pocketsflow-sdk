/** `pocketsflow help` and `pocketsflow <command> --help`. */
import { TRIGGER_EVENTS } from './events';
import { c, pad } from './ui';

interface Command {
  name: string;
  args?: string;
  about: string;
  options?: Array<[string, string]>;
  examples?: string[];
}

const KEY: Array<[string, string]> = [
  ['--test, --live', 'Which side of your account (default: your last sign-in)'],
  ['--key <pk_…>', 'Use this API key instead of your sign-in'],
];
const JSON_OUT: [string, string] = ['--json', 'Print JSON, for scripts and AI agents'];

const GROUPS: Array<{ title: string; commands: Command[] }> = [
  {
    title: 'Start',
    commands: [
      {
        name: 'create',
        args: '[folder]',
        about: 'A new app with sign-in, a landing page and payments',
        options: [
          ['--sell <type>', 'subscription, credits, one-time or license'],
          ['--name <name>', 'Name of the product'],
          ['--price <amount>', 'Its price: per month for a plan'],
          ['--billing <type>', 'Plans: monthly, yearly or both'],
          ['--yearly <amount>', 'Plans: the price per year'],
          ['--trial <days>', 'Plans: free days first'],
          ['--credits <count>', 'Credits: how many in the pack'],
          ['--devices <count>', 'License keys: devices per key'],
          ['--products <json>', 'Several products at once'],
          ['--tagline <text>', 'The headline of the landing page'],
          ['--key <pk_test_…>', 'Use this test key instead of signing in'],
          ['--no-install', "Don't install the packages"],
          ['--no-agents', 'Leave out AGENTS.md'],
          ['--no-git', "Don't start a git repository"],
          ['-y, --yes', 'No questions: a Pro plan, unless the options say otherwise'],
        ],
        examples: ['npx pocketsflow create my-app', 'npx pocketsflow create my-saas --sell subscription --price 19 --yearly 190 --yes'],
      },
      {
        name: 'init',
        about: 'Add payments to the app in this folder',
        options: [
          ['--key <pk_…>', 'Use this API key instead of signing in'],
          ['--live', 'Get a live key (default: a test key)'],
          ['--product <id>', 'Use this product or subscription plan'],
          ['--name <name>', 'Name of the product to create'],
          ['--price <amount>', 'Its price'],
          ['--billing <type>', 'once, monthly or yearly'],
          ['--url <https://…>', 'Your deployed app: registers the webhook there'],
          ['--no-install', "Don't install the pocketsflow package"],
          ['--force', 'Overwrite route files that already exist'],
          ['-y, --yes', 'No questions: take the defaults. Can publish a product'],
        ],
      },
      { name: 'login', about: 'Sign in on this computer', options: [['--test, --live', 'Skip the question'], ['--key <pk_…>', 'Save this key instead of using the browser']] },
      { name: 'logout', about: 'Forget the sign-in on this computer' },
      { name: 'whoami', about: 'The account and mode in use', options: [...KEY, JSON_OUT] },
    ],
  },
  {
    title: 'Flowy',
    commands: [
      {
        name: 'flowy',
        args: '[question]',
        about: 'Ask about your business, or have it do the work',
        options: [['--model <id>', 'The AI model to use (default: auto)'], ...KEY, ['--json', 'Print the answer as JSON, without a chat']],
        examples: ['npx pocketsflow flowy "How were my sales this week?"', 'npx pocketsflow flowy "Make a 20% launch discount"'],
      },
      {
        name: 'topup',
        about: 'Buy Flowy tokens',
        options: [['--pack <name>', 'small, medium, large or xl'], ['--amount <usd>', 'Any amount, from 5 to 500'], ['--json', 'Print the checkout link only']],
        examples: ['npx pocketsflow topup --pack medium'],
      },
    ],
  },
  {
    title: 'Sell',
    commands: [
      { name: 'stats', about: 'Visits, checkouts and sales', options: [['--days <30>', 'How far back, up to 365'], ...KEY, JSON_OUT] },
      { name: 'orders', about: 'Your latest orders', options: [['--limit <10>', 'How many, up to 100'], ...KEY, JSON_OUT] },
      {
        name: 'products',
        args: '[create]',
        about: 'List your products, or create one',
        options: [
          ['--name <name>', 'With create: its name'],
          ['--price <amount>', 'With create: its price, in your currency'],
          ['--billing <type>', 'With create: once, monthly or yearly'],
          ['--draft', "With create: don't publish it yet"],
          ['--limit <20>', 'How many to list, up to 100'],
          ...KEY,
          JSON_OUT,
        ],
        examples: ['npx pocketsflow products create --name "Pro" --price 19 --billing monthly'],
      },
      { name: 'link', args: '[product]', about: 'A link buyers can pay on', options: [...KEY, JSON_OUT] },
      { name: 'customers', about: 'Your newest customers', options: [['--limit <10>', 'How many, up to 100'], ...KEY, JSON_OUT] },
      { name: 'balance', about: 'What you earned and can withdraw', options: [...KEY, JSON_OUT] },
      { name: 'open', args: '[page]', about: 'Open the dashboard: orders, payouts, keys, docs…' },
    ],
  },
  {
    title: 'Build',
    commands: [
      {
        name: 'listen',
        about: 'Real payment events, delivered to localhost',
        options: [
          ['--port <3000>', 'Where your app listens'],
          ['--url <url>', 'Full local address, instead of --port'],
          ['--events <a,b>', 'Only these events, or all'],
          ...KEY,
        ],
        examples: ['npx pocketsflow listen --port 4000', 'npx pocketsflow listen --events order.completed,order.refunded'],
      },
      {
        name: 'trigger',
        args: '[event]',
        about: 'Send a signed test event to your app',
        options: [
          ['event', TRIGGER_EVENTS.join(', ')],
          ['--port <3000>', 'Where your dev server listens'],
          ['--url <url>', 'Full webhook URL, instead of --port'],
          ['--ref <id>', 'clientReferenceId on the event (your user id)'],
        ],
      },
      { name: 'webhook', args: '<url>', about: "Register your deployed app's webhook", options: [['--live', 'With your live sign-in, for real sales'], ['--key <pk_…>', "Use this key instead of the app's"]] },
      {
        name: 'setup',
        about: 'Payment routes for coding agents: offline, no account',
        options: [
          ['--model <type>', 'once, subscription or credits (default: once)'],
          ['--credits <count>', 'Whole credits per purchase (default: 500 for credits)'],
          ['--name <name>', 'Display name (default: Pro or Credit pack)'],
          ['--price <amount>', 'Preview only, USD (monthly for subscriptions)'],
          ['--dry-run', 'Inspect and simulate without writing'],
          ['--json', 'Structured report for coding agents'],
          ['--alongside', 'Allow separate routes beside another payment dependency'],
        ],
        examples: ['npx pocketsflow setup --dry-run --json'],
      },
      { name: 'connect', args: '--product <id>', about: 'After setup: link a test product' },
    ],
  },
];

const ALL = GROUPS.flatMap((group) => group.commands);
export const COMMANDS: string[] = ALL.map((command) => command.name);

const DOCS = 'https://docs.pocketsflow.com/developers/cli';

export function help(name?: string): string {
  const one = ALL.find((command) => command.name === name);
  if (one) return helpFor(one);
  const size = Math.max(...ALL.map((command) => `${command.name} ${command.args ?? ''}`.length));
  const lines = [`  ${c.bold('Usage')}  ${c.accent('npx pocketsflow')} ${c.dim('[command]')}`, ''];
  for (const group of GROUPS) {
    lines.push(`  ${c.bold(group.title)}`);
    for (const command of group.commands) {
      const label = `${c.accent(command.name)}${command.args ? ` ${c.dim(command.args)}` : ''}`;
      lines.push(`    ${pad(label, size)}   ${command.about}`);
    }
    lines.push('');
  }
  lines.push(`  ${c.dim('Options of a command:')} npx pocketsflow create --help`, `  ${c.dim('Docs:')} ${c.accent(DOCS)}`, '');
  return lines.join('\n');
}

/** One option, its text wrapped under itself on a narrow terminal. */
function option(flag: string, what: string, size: number): string[] {
  const room = Math.max(24, Math.min(process.stdout.columns || 100, 100) - size - 8);
  const lines = [''];
  for (const word of what.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > room) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines.map((line, index) => `    ${pad(index ? '' : flag, size)}   ${c.dim(line)}`);
}

function helpFor(command: Command): string {
  const lines = [
    `  ${c.bold(command.about)}`,
    '',
    `  ${c.accent(`npx pocketsflow ${command.name}`)}${command.args ? ` ${c.dim(command.args)}` : ''}`,
    '',
  ];
  if (command.options?.length) {
    const size = Math.max(...command.options.map(([flag]) => flag.length));
    lines.push(`  ${c.bold('Options')}`, ...command.options.flatMap(([flag, what]) => option(flag, what, size)), '');
  }
  if (command.examples?.length) lines.push(`  ${c.bold('Examples')}`, ...command.examples.map((line) => `    ${c.accent(line)}`), '');
  lines.push(`  ${c.dim('Docs:')} ${c.accent(DOCS)}`, '');
  return lines.join('\n');
}
