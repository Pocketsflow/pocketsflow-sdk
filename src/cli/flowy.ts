/**
 * `pocketsflow flowy`: the same Flowy as in the dashboard, in the terminal.
 * It reads the account, proposes changes and runs them only after a yes here.
 * Messages spend the account's Flowy tokens; `pocketsflow topup` buys more
 * (the payment itself always happens in the browser).
 */
import { PocketsflowError } from '../types';
import { openBrowser } from './auth';
import { type Flags, type Session, accountName, dashboardUrl, openSession, str } from './config';
import { json, money } from './store';
import { Cancelled, type Choice, ask, c, clean, confirm, endRail, fail, gap, info, interactive, intro, live, note, ok, outro, select, spin, step, text, warn, wrap } from './ui';

export interface Tokens {
  balance: number;
  purchased: number;
  monthly: number;
  tier: 'free' | 'paid';
  renewsAt: string;
  costs: { message: number; build: number };
  packs: Array<{ id: string; tokens: number; priceCents: number }>;
  custom: { minCents: number; maxCents: number; steps: Array<{ fromCents: number; perDollar: number }> } | null;
}

interface Action {
  id: string;
  title: string;
  fields: Array<{ label: string; value: string }>;
  destructive: boolean;
  status: string;
  result?: string;
  link?: { href: string };
}

interface Message {
  role: string;
  content: string;
  actionIds?: string[];
  activity?: string[];
  choices?: string[];
  steps?: Array<{ text: string; done: boolean }>;
}

interface Turn {
  messages: Message[];
  actions: Action[];
  tokens?: Tokens;
}

interface State {
  conversation: { messages: Message[]; actions: Action[] } | null;
  tokens: Tokens | null;
  models: { choices: Array<{ id: string; label: string; blurb: string; multiplier: number; available: boolean }>; autoMultiplier: number } | null;
}

// ---------------------------------------------------------------------------
// The stream
// ---------------------------------------------------------------------------

/** Server-sent events from a response body, as `[event, data]`. */
export async function* sse(body: AsyncIterable<Uint8Array>): AsyncGenerator<[string, unknown]> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    // On the whole buffer: a chunk can end between the \r and the \n.
    buffer = (buffer + decoder.decode(chunk, { stream: true })).replace(/\r\n/g, '\n');
    let end: number;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const name = /^event: ?(.*)$/m.exec(block)?.[1] ?? 'message';
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) yield [name, JSON.parse(data)];
    }
  }
}

async function send(session: Session, path: string, body: unknown, onProgress: (event: Record<string, string>) => void): Promise<Turn> {
  const response = await fetch(`${session.apiUrl}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.apiKey}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
  });
  const problem = (status: number, value: Record<string, unknown>) =>
    new PocketsflowError(clean(value.message ?? value.error) || `Flowy answered ${status}`, value.code as string, status, value);
  if (!/event-stream/.test(response.headers.get('content-type') ?? '')) {
    const value = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) throw problem(response.status, value);
    return value as unknown as Turn;
  }
  for await (const [name, data] of sse(response.body as unknown as AsyncIterable<Uint8Array>)) {
    if (name === 'progress') onProgress(data as Record<string, string>);
    else if (name === 'done') return data as Turn;
    else if (name === 'error') throw problem((data as { status?: number }).status ?? 500, data as Record<string, unknown>);
  }
  throw new PocketsflowError('The connection closed before Flowy finished. The answer is in your dashboard.', undefined, 502);
}

// ---------------------------------------------------------------------------
// What Flowy writes
// ---------------------------------------------------------------------------

/** Flowy's text for a terminal: bold, code and links with their full address. */
export function renderReply(raw: string, app: string): string[] {
  return raw
    .replace(/\[\[(choices|steps)\]\][\s\S]*$/i, '')
    .trim()
    .split('\n')
    .map((line) =>
      clean(line.replace(/^(\s*)[-*] /, '$1• ').replace(/^#+ /, ''))
        .replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
          const url = href.startsWith('/') ? `${app}${href}` : href;
          return label === url ? c.accent(url) : `${label} ${c.accent(url)}`;
        })
        .replace(/\*\*([^*]+)\*\*/g, (_all, bold: string) => c.bold(bold))
        .replace(/`([^`]+)`/g, (_all, code: string) => c.accent(code))
    )
    .filter((line, i, all) => line || (i > 0 && all[i - 1]));
}

async function answer(session: Session, path: string, body: unknown): Promise<Turn> {
  const app = dashboardUrl(session.apiUrl);
  const view = live('Thinking');
  let written = '';
  try {
    return await send(session, path, body, (event) => {
      if (event.type === 'text') written += event.text;
      else if (event.type === 'text_reset') written = '';
      else if (event.type === 'step') view.title(event.label ? clean(event.label) : 'Asking the team');
      // A half-written [[choices]] block is not text.
      view.body(written.replace(/\[(\[.*)?$/s, '').trim() ? renderReply(written.replace(/\[$/, ''), app) : []);
    });
  } finally {
    view.stop();
  }
}

function show(turn: Turn, app: string): void {
  for (const message of turn.messages.filter((m) => m.role === 'assistant')) {
    const looked = message.activity?.length ? clean(message.activity.join(' · ')) : undefined;
    step('Flowy', looked);
    for (const line of renderReply(message.content, app)) for (const row of wrap(line)) text(row);
    if (message.steps?.length) {
      gap();
      for (const s of message.steps) text(`${s.done ? c.green('✓') : c.dim('○')} ${s.done ? c.dim(clean(s.text)) : clean(s.text)}`);
    }
    gap();
  }
}

/** The cards this turn put up, each answered yes or no. */
async function settleActions(session: Session, turn: Turn): Promise<void> {
  const app = dashboardUrl(session.apiUrl);
  let current = turn;
  for (;;) {
    const fresh = new Set(current.messages.flatMap((message) => message.actionIds ?? []));
    const open = current.actions.filter((action) => fresh.has(action.id) && action.status === 'pending');
    if (!open.length) return;
    let next: Turn | null = null;
    for (const action of open) {
      const size = Math.max(0, ...action.fields.map((field) => clean(field.label).length));
      note(
        clean(action.title),
        action.fields.map((field) => `${c.dim(clean(field.label).padEnd(size))}  ${clean(field.value)}`)
      );
      const yes = await confirm(action.destructive ? 'Do it? This cannot be undone' : 'Do it?', !action.destructive);
      if (!yes) {
        await session.client.request('POST', `/flowy/actions/${encodeURIComponent(action.id)}/cancel`, { body: {} });
        continue;
      }
      const done = await answer(session, `/flowy/actions/${encodeURIComponent(action.id)}/confirm`, {});
      const outcome = done.actions.find((a) => a.id === action.id);
      if (outcome?.status === 'confirmed') ok(clean(outcome.result) || 'Done', outcome.link && c.accent(address(outcome.link.href, app)));
      else fail(clean(outcome?.result) || 'That did not go through.');
      gap();
      show(done, app);
      if (done.messages.some((message) => message.actionIds?.length)) next = done;
    }
    if (!next) return;
    current = next;
  }
}

const address = (href: string, app: string) => clean(href.startsWith('/') ? `${app}${href}` : href);
const count = (n: number) => new Intl.NumberFormat('en-US').format(n);
const low = (tokens: Tokens) => tokens.balance < tokens.costs.message * 3;

// ---------------------------------------------------------------------------
// flowy
// ---------------------------------------------------------------------------

const COMMANDS = '/new · /model · /topup · /exit';

export async function flowy(flags: Flags, question?: string): Promise<number> {
  const session = openSession(flags);
  const app = dashboardUrl(session.apiUrl);
  let model = str(flags.model);
  const say = (message: string) => answer(session, '/flowy/messages', { message, ...(model ? { model } : {}) });

  if (flags.json || !interactive()) {
    if (!question) throw new Error('Ask something: npx pocketsflow flowy "How were my sales this week?"');
    const turn = await say(question);
    if (flags.json) return json(turn);
    for (const message of turn.messages.filter((m) => m.role === 'assistant')) {
      for (const line of renderReply(message.content, app)) text(line);
    }
    if (turn.messages.some((message) => message.actionIds?.length)) {
      warn('This needs your yes. Run it in a terminal: npx pocketsflow flowy');
    }
    return 0;
  }

  const state = await session.client.request<State>('GET', '/flowy');
  const me = await session.client.users.me();
  let tokens = state.tokens;
  intro('pocketsflow flowy', `${clean(accountName(me))} · ${session.mode} mode`);
  if (!question) {
    step(state.conversation?.messages.length ? 'Back to your last chat' : 'Ask anything, or have it do the work');
    info(state.conversation?.messages.length ? 'Your last chat is still open. /new starts another.' : 'How were my sales this week? · Make a 20% launch discount · Create a $19 ebook');
    gap();
  }

  let message = question;
  /** The message is already on screen: it is being sent again. */
  let shown = false;
  for (;;) {
    try {
      if (!message) {
        const left = tokens ? `${tokenCount(tokens.balance)} tokens left` : '';
        message = await ask('You', {
          hint: tokens && low(tokens) ? `${c.yellow(left)} ${c.dim(`· ${COMMANDS}`)}` : c.dim([left, COMMANDS].filter(Boolean).join(' · ')),
          validate: (value) => (value ? (value.length > 4000 ? 'Keep it under 4,000 characters' : null) : 'Write a message, or /exit'),
        });
      } else if (!shown) {
        step('You');
        for (const row of wrap(clean(message))) text(c.dim(row));
        gap();
      }
      shown = false;
      const command = /^\/(\w+)$/.exec(message)?.[1];
      if (command) {
        message = undefined;
        if (['exit', 'quit', 'q'].includes(command)) break;
        if (command === 'new') {
          await session.client.request('POST', '/flowy/reset', { body: {} });
          ok('New chat', 'the old one is in your dashboard');
          gap();
        } else if (command === 'topup') tokens = (await buy(session, flags)) ?? tokens;
        else if (command === 'model') model = (await pickModel(state)) ?? model;
        else {
          info(`Commands: ${COMMANDS}`);
          gap();
        }
        continue;
      }

      const turn = await say(message);
      message = undefined;
      tokens = turn.tokens ?? tokens;
      show(turn, app);
      await settleActions(session, turn);
      const choices = turn.messages[turn.messages.length - 1]?.choices ?? [];
      if (choices.length) {
        const picked = await select<string | null>('Next', [
          ...choices.map((label) => ({ label, value: label })),
          { label: 'Something else', value: null },
        ], { quiet: true });
        message = picked ?? undefined;
      }
    } catch (error) {
      if (error instanceof Cancelled) {
        // Esc in a list goes back to writing; Ctrl+C at the prompt leaves.
        if (!error.escaped) break;
        message = undefined;
        continue;
      }
      if (!(error instanceof PocketsflowError) || error.status === 401 || error.status === 403) throw error;
      if (error.code === 'FLOWY_TOKENS_OUT') {
        tokens = (error.body?.tokens as Tokens) ?? tokens;
        warn(`Flowy needs more tokens for that. You have ${tokenCount(tokens?.balance ?? 0)}.`);
        gap();
        const bought = await buy(session, flags).catch((problem) => {
          if (problem instanceof Cancelled) return null;
          throw problem;
        });
        tokens = bought ?? tokens;
        // Paid: the message that ran out goes again by itself.
        if (bought) shown = true;
        else message = undefined;
        continue;
      }
      fail(error.message);
      gap();
      message = undefined;
    }
  }
  outro('See you soon.');
  return 0;
}

async function pickModel(state: State): Promise<string | undefined> {
  const models = state.models?.choices.filter((choice) => choice.available) ?? [];
  if (!models.length) {
    info('Flowy picks the model by itself right now.');
    gap();
    return undefined;
  }
  return select('Which model?', [
    { label: 'Auto', value: 'auto', hint: `${tokenCount(state.models!.autoMultiplier)} tokens a message` },
    ...models.map((choice) => ({ label: choice.label, value: choice.id, hint: `${tokenCount(choice.multiplier)} tokens a message` })),
  ], { hints: 'all' });
}

// ---------------------------------------------------------------------------
// topup
// ---------------------------------------------------------------------------

/**
 * Tokens as the dashboard shows them: 1,000 times the API's number. Display
 * only, the API's own fields stay as they are.
 */
const tokenCount = (tokens: number): string => count(Math.round(tokens * 1000));

/** Tokens for an amount: more per dollar the more you buy (whole tokens). */
export function tokensFor(cents: number, custom: NonNullable<Tokens['custom']>): number {
  const rate = [...custom.steps].sort((a, b) => b.fromCents - a.fromCents).find((s) => cents >= s.fromCents);
  return Math.floor((cents / 100) * (rate?.perDollar ?? 0));
}

const readTokens = (session: Session) => session.client.request<Tokens>('GET', '/flowy/tokens');

/** Pick a pack, pay in the browser, wait for the tokens. Null when they never came. */
async function buy(session: Session, flags: Flags): Promise<Tokens | null> {
  const before = await readTokens(session);
  type Pick = { pack: string } | { amountCents: number };
  const { custom } = before;
  const amountOf = (value: string) => Math.round(Number(value.replace(/^\$/, '')) * 100);
  const amountProblem = (value: string) =>
    custom && amountOf(value) >= custom.minCents && amountOf(value) <= custom.maxCents
      ? null
      : `An amount from ${money((custom?.minCents ?? 0) / 100)} to ${money((custom?.maxCents ?? 0) / 100)}`;

  let picked: Pick;
  const wantedPack = str(flags.pack);
  const wantedAmount = str(flags.amount);
  if (wantedAmount) {
    const problem = amountProblem(wantedAmount);
    if (problem) throw new Error(`${problem}.`);
    picked = { amountCents: amountOf(wantedAmount) };
  } else if (wantedPack) {
    if (!before.packs.some((pack) => pack.id === wantedPack)) throw new Error(`Pick a pack: ${before.packs.map((pack) => pack.id).join(', ')}`);
    picked = { pack: wantedPack };
  } else if (!interactive()) throw new Error(`Pick a pack: --pack ${before.packs.map((pack) => pack.id).join(' | ')}`);
  else {
    const each = before.costs.message;
    const choices: Choice<Pick | null>[] = before.packs.map((pack) => ({
      label: `${tokenCount(pack.tokens)} tokens`,
      value: { pack: pack.id },
      hint: `${money(pack.priceCents / 100)}  about ${count(Math.floor(pack.tokens / each))} messages`,
    }));
    if (custom) choices.push({ label: 'Another amount', value: null, hint: `${money(custom.minCents / 100)} to ${money(custom.maxCents / 100)}` });
    const choice = await select('How many tokens?', choices, { hints: 'all' });
    if (choice) picked = choice;
    else {
      const amount = await ask('Amount in USD', { validate: amountProblem });
      picked = { amountCents: amountOf(amount) };
      info(`${tokenCount(tokensFor(picked.amountCents, custom!))} tokens`);
    }
  }

  const { url } = await session.client.request<{ url: string }>('POST', '/flowy/tokens/checkout', { body: picked });
  if (flags.json || !interactive()) {
    if (flags.json) json({ url });
    else text(url);
    return null;
  }
  if (session.mode === 'test') info('Tokens are a real payment, in test mode too.');
  info('Pay in your browser. If it does not open, use this link:');
  text(c.accent(clean(url)));
  gap();
  openBrowser(url);
  const after = await spin(
    'Waiting for your payment',
    async () => {
      for (const end = Date.now() + 15 * 60_000; Date.now() < end; ) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const now = await readTokens(session).catch(() => null);
        if (now && now.purchased > before.purchased) return now;
      }
      return null;
    },
    (now) => (now ? `Added ${tokenCount(now.purchased - before.purchased)} tokens ${c.dim(`${tokenCount(now.balance)} left`)}` : '')
  );
  if (!after) info('No payment yet. The tokens arrive by themselves once it is paid.');
  gap();
  return after;
}

export async function topup(flags: Flags): Promise<number> {
  const session = openSession(flags);
  if (flags.json || !interactive()) {
    await buy(session, flags);
    return 0;
  }
  intro('pocketsflow topup');
  const now = await spin('Reading your balance', () => readTokens(session), (t) => c.bold(`${tokenCount(t.balance)} Flowy tokens left`));
  info(`Your plan adds ${tokenCount(now.monthly)} a month. Tokens you buy never expire.`);
  gap();
  const after = await buy(session, flags);
  if (!after) endRail('No tokens added.');
  else outro('Ask away: npx pocketsflow flowy');
  return 0;
}
