/**
 * Terminal output and prompts for the CLI, with no dependencies.
 *
 * In a terminal, commands draw one connected rail: a filled label, a diamond
 * per step, the open prompt in blue. Piped or in CI there is no rail, no
 * colour and no prompt: plain lines, and every question takes its default.
 */
import * as readline from 'node:readline';
import { banner, c, setLight } from './theme';

export { c } from './theme';

export const interactive = (): boolean => !!process.stdin.isTTY && !!process.stdout.isTTY;

const columns = (): number => process.stdout.columns || 80;
const rows = (): number => process.stdout.rows || 24;
const write = (text: string): void => {
  process.stdout.write(text);
};

/** The last printed row, so two gaps in a row stay one. */
let lastRow = '';
export const log = (line = ''): void => {
  lastRow = line;
  write(`${line}\n`);
};

// ---------------------------------------------------------------------------
// Text width
// ---------------------------------------------------------------------------

 
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;
const ZERO = /[\p{Mn}\p{Me}\u200b-\u200f\ufe00-\ufe0f]/u;
const charWidth = (char: string) => (ZERO.test(char) ? 0 : WIDE.test(char) ? 2 : 1);

/** Columns a string takes on screen, without its colour codes. */
export const width = (text: string): number =>
  [...text.replace(ANSI, '')].reduce((sum, char) => sum + charWidth(char), 0);

/** Cuts a line (colour codes kept) so it never wraps. */
export function fit(text: string, max: number): string {
  if (width(text) <= max) return text;
  let out = '';
  let used = 0;
  for (const part of text.split(/(\u001b\[[0-9;?]*[A-Za-z])/)) {
    if (part.startsWith('\u001b[')) {
      out += part;
      continue;
    }
    for (const char of part) {
      const w = charWidth(char);
      if (used + w > max - 1) {
        if (used < max) out += '…';
        used = max;
        break;
      }
      out += char;
      used += w;
    }
  }
  return out;
}

export const pad = (text: string, size: number, right = false): string => {
  const space = ' '.repeat(Math.max(0, size - width(text)));
  return right ? space + text : text + space;
};

/**
 * Text that came from the API (names, emails) as one printable line. Control
 * characters go, so a buyer's name can never move the cursor or recolour the
 * terminal.
 */
export const clean = (value: unknown): string =>
  String(value ?? '')
     
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .trim();

/** A paragraph as rows that fit beside the rail, broken between words. */
export function wrap(value: string, max = Math.min(columns() - 6, 88)): string[] {
  const indent = /^(\s*(?:• |\d+\. )?)/.exec(value)?.[1].length ?? 0;
  const out = [''];
  for (const word of value.split(' ')) {
    const last = out[out.length - 1];
    if (last.trim() && width(last) + width(word) + 1 > max) out.push(`${' '.repeat(indent)}${word}`);
    else out[out.length - 1] = out.length === 1 && !last && !word ? ' ' : last && last !== ' ' ? `${last} ${word}` : `${last}${word}`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The rail
// ---------------------------------------------------------------------------

let rail = false;
const BAR = () => c.dim('│');
const line = (text = ''): string => (rail ? `${BAR()}${text ? `  ${text}` : ''}` : text ? `  ${text}` : '');

/** The wordmark, once per run, at the top of an interactive command. */
export async function showBanner(version: string): Promise<void> {
  if (!interactive()) return;
  await detectBackground();
  log();
  for (const row of banner(version, columns())) log(row);
  log();
}

/** Opens the rail with the command's label. */
export function intro(label: string, detail?: string): void {
  if (!interactive()) return;
  rail = true;
  log(`${c.dim('┌')}  ${c.tag(label)}${detail ? `  ${c.dim(detail)}` : ''}`);
  log(BAR());
}

/** Closes the rail. */
export function outro(text: string): void {
  if (!rail) {
    log(`  ${c.green(text)}`);
    return;
  }
  log(`${c.dim('└')}  ${c.green(text)}`);
  log();
  rail = false;
}

/** Closes the rail when a command stops early. `null` closes it silently. */
export function endRail(text: string | null = 'Stopped.'): void {
  if (!rail) return;
  if (text === null) {
    // The last bar row becomes the end of the rail.
    write(`\u001b[1A\u001b[2K${c.dim('└')}\n\n`);
    rail = false;
    return;
  }
  log(`${c.dim('└')}  ${c.dim(text)}`);
  log();
  rail = false;
}

/** A finished step: green diamond, title, then its details below. */
export function step(title: string, detail?: string): void {
  if (rail) log(`${c.green('◇')}  ${c.bold(title)}${detail ? `  ${c.dim(detail)}` : ''}`);
  else {
    log();
    log(`  ${c.bold(title)}${detail ? `  ${c.dim(detail)}` : ''}`);
  }
}
/** An empty rail row between two steps. */
export const gap = (): void => {
  if (rail && lastRow !== BAR()) log(BAR());
};

export const text = (value = ''): void => log(line(value));
export const ok = (value: string, detail?: string): void =>
  log(line(`${c.green('✓')} ${value}${detail ? `  ${detail.includes('\u001b[') ? detail : c.dim(detail)}` : ''}`));
export const info = (value: string): void => log(line(c.dim(value)));
export const warn = (value: string): void => log(line(`${c.yellow('!')} ${value}`));
export const fail = (value: string): void => log(line(`${c.red('✗')} ${value}`));

/** A titled box hanging off the rail, for next steps. */
export function note(title: string, lines: string[]): void {
  if (!rail) {
    log();
    log(`  ${c.bold(title)}`);
    for (const l of lines) log(`    ${l}`);
    return;
  }
  const inner = Math.min(columns() - 6, Math.max(width(title) + 4, ...lines.map((l) => width(l) + 2)));
  const side = c.dim('│');
  gap();
  log(`${c.dim('├─')} ${c.bold(title)} ${c.dim(`${'─'.repeat(Math.max(1, inner - width(title) - 1))}╮`)}`);
  log(`${side}${' '.repeat(inner + 2)}${side}`);
  for (const l of lines) log(`${side}  ${pad(fit(l, inner - 1), inner)}${side}`);
  log(`${side}${' '.repeat(inner + 2)}${side}`);
  log(`${c.dim(`├${'─'.repeat(inner + 2)}╯`)}`);
  log(BAR());
}

/** Rows in aligned columns. Numbers go right. */
export function table(head: string[], body: string[][], options: { right?: number[] } = {}): void {
  const right = new Set(options.right ?? []);
  const sizes = head.map((h, i) => Math.max(width(h), ...body.map((row) => width(row[i] ?? ''))));
  // Too wide for the window: the widest text column gives way.
  const room = columns() - 5 - 2 * (head.length - 1);
  while (sizes.reduce((a, b) => a + b, 0) > room) {
    const widest = sizes.reduce((best, s, i) => (!right.has(i) && s > sizes[best] ? i : best), 0);
    if (sizes[widest] <= 8) break;
    sizes[widest]--;
  }
  const row = (cells: string[]) =>
    cells.map((cell, i) => pad(process.stdout.isTTY ? fit(cell, sizes[i]) : cell, sizes[i], right.has(i))).join('  ').trimEnd();
  text(c.dim(row(head)));
  for (const cells of body) text(row(cells));
}

/** `████████░░`: a share of the largest value. */
export function bar(value: number, max: number, size = 24): string {
  const eighths = max > 0 ? Math.round((Math.max(0, value) / max) * size * 8) : 0;
  const full = Math.floor(eighths / 8);
  const rest = eighths % 8;
  const drawn = `${'█'.repeat(full)}${rest ? ' ▏▎▍▌▋▊▉'[rest] : ''}` || (value > 0 ? '▏' : '');
  return c.accent(pad(drawn, size));
}

// ---------------------------------------------------------------------------
// Waiting
// ---------------------------------------------------------------------------

const hideCursor = () => write('\u001b[?25l');
const showCursor = () => write('\u001b[?25h');
let cursorHidden = false;
process.on('exit', () => {
  if (cursorHidden) showCursor();
});

/** Runs `task` behind a spinner, then settles the line into a finished step. */
export async function spin<T>(
  title: string,
  task: () => Promise<T>,
  done?: string | ((result: T) => string)
): Promise<T> {
  const settle = (result: T) => (typeof done === 'function' ? done(result) : (done ?? title));
  if (!interactive()) {
    const result = await task();
    ok(settle(result));
    return result;
  }
  const frames = ['◒', '◐', '◓', '◑'];
  let i = 0;
  const draw = () => write(`\r\u001b[2K${c.accent(frames[i++ % frames.length])}  ${fit(title, columns() - 4)}${c.dim('…')}`);
  hideCursor();
  cursorHidden = true;
  draw();
  const timer = setInterval(draw, 90);
  const stop = () => {
    clearInterval(timer);
    write('\r\u001b[2K');
    showCursor();
    cursorHidden = false;
  };
  const interrupt = () => {
    stop();
    process.exit(130);
  };
  process.once('SIGINT', interrupt);
  try {
    const result = await task();
    stop();
    const message = settle(result);
    if (message) {
      if (rail) log(`${c.green('◇')}  ${fit(message, columns() - 4)}`);
      else ok(message);
    }
    return result;
  } catch (error) {
    stop();
    throw error;
  } finally {
    process.off('SIGINT', interrupt);
  }
}

/**
 * A block that is redrawn while something is written: a spinner, a title and
 * the text so far. It is wiped on `stop`, and the finished text is printed
 * for good by the caller. Taller than the window, only its end shows.
 */
export function live(title: string): { title: (value: string) => void; body: (lines: string[]) => void; stop: () => void } {
  if (!interactive()) return { title: () => undefined, body: () => undefined, stop: () => undefined };
  const frames = ['◒', '◐', '◓', '◑'];
  let i = 0;
  let name = title;
  let lines: string[] = [];
  let drawn = 0;
  const wipe = () => (drawn ? `\u001b[${drawn}A` : '');
  const draw = () => {
    const max = columns() - 1;
    const view = lines.flatMap((l) => wrap(l)).slice(-Math.max(3, rows() - 4));
    const out = [`${c.accent(frames[i % frames.length])}  ${c.bold(view.length ? 'Flowy' : name)}${view.length ? '' : c.dim('…')}`, ...view.map((l) => `${openBar()}  ${l}`)];
    write(`${wipe()}${out.map((l) => `\u001b[2K${fit(l, max)}`).join('\n')}\n\u001b[0J`);
    drawn = out.length;
  };
  hideCursor();
  cursorHidden = true;
  draw();
  const timer = setInterval(() => {
    i++;
    draw();
  }, 90);
  const stop = () => {
    clearInterval(timer);
    process.off('SIGINT', interrupt);
    write(`${wipe()}\r\u001b[0J`);
    drawn = 0;
    showCursor();
    cursorHidden = false;
  };
  const interrupt = () => {
    stop();
    endRail();
    process.exit(130);
  };
  process.once('SIGINT', interrupt);
  return {
    title: (value) => {
      name = value;
    },
    body: (value) => {
      lines = value;
    },
    stop,
  };
}

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

/** Thrown when the person presses Ctrl+C or Esc in a prompt. */
export class Cancelled extends Error {
  /** `escaped`: Esc in a list, rather than Ctrl+C. */
  constructor(readonly escaped = false) {
    super('Cancelled');
    this.name = 'Cancelled';
  }
}

/** Terminal rows a printed line takes once it wraps. */
const wrapped = (length: number) => Math.max(1, Math.ceil(length / columns()));
const erase = (count: number) => write(`\u001b[${count}A\u001b[0J`);

function settled(question: string, answer: string): void {
  if (rail) {
    log(`${c.green('◇')}  ${c.bold(question)}`);
    for (const row of wrap(answer)) log(`${BAR()}  ${c.dim(row)}`);
    log(BAR());
  } else log(`  ${c.green('✓')} ${question} ${c.dim('·')} ${answer}`);
}

const openMark = () => (rail ? `${c.accent('◆')}  ` : `${c.accent('◆')} `);
const openBar = () => (rail ? c.accent('│') : ' ');

/** One line of text. `secret` hides what is typed (an API key). */
export async function ask(
  question: string,
  options: { default?: string; secret?: boolean; hint?: string; validate?: (value: string) => string | null } = {}
): Promise<string> {
  if (!interactive()) {
    const value = options.default ?? '';
    const problem = options.validate?.(value);
    if (problem) throw new Error(`${question}: ${problem}`);
    return value;
  }
  let problem: string | null = null;
  for (;;) {
    const hint = options.default ? c.dim(`  Enter for ${options.default}`) : options.hint ? `  ${options.hint}` : '';
    log(fit(`${openMark()}${c.bold(question)}${hint}`, columns() - 1));
    if (problem) log(`${openBar()}  ${c.yellow(problem)}`);
    const { answer, typed } = await readLine(`${openBar()}  `, !!options.secret);
    erase(wrapped(3 + width(typed)) + (problem ? 2 : 1));
    const value = answer.trim() || options.default || '';
    problem = options.validate?.(value) ?? null;
    if (!problem) {
      settled(question, options.secret ? maskKey(value) : clean(value));
      return value;
    }
  }
}

function readLine(prompt: string, secret: boolean): Promise<{ answer: string; typed: string }> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    let shown = '';
    if (secret) {
      // Echo a dot per character instead of the key itself.
      const out = rl as unknown as { _writeToOutput: (s: string) => void };
      out._writeToOutput = (s: string) => {
        if (!muted) write(s);
        else if (s.includes('\n') || s.includes('\r')) write('\n');
        else {
          const dots = '•'.repeat(s.length);
          shown += dots;
          write(c.dim(dots));
        }
      };
    }
    let answered = false;
    // Ctrl+C, or Ctrl+D on an empty line.
    rl.on('SIGINT', () => rl.close());
    rl.on('close', () => {
      if (answered) return;
      write('\n');
      reject(new Cancelled());
    });
    rl.question(prompt, (answer) => {
      answered = true;
      rl.close();
      resolve({ answer, typed: secret ? shown : answer });
    });
    muted = secret;
  });
}

export interface Choice<T> {
  label: string;
  value: T;
  hint?: string;
}

interface SelectOptions {
  initial?: number;
  /** Show every hint, not only the active row's (prices, ids). */
  hints?: 'active' | 'all';
  /** Leave no row behind: the caller shows what was picked. */
  quiet?: boolean;
}

/**
 * Pick one with the arrow keys (or a number), Enter to confirm. Lists of more
 * than eight filter as you type.
 */
export async function select<T>(question: string, choices: Choice<T>[], options: SelectOptions = {}): Promise<T> {
  if (!choices.length) throw new Error(`${question}: nothing to choose from`);
  const initial = options.initial ?? 0;
  if (!interactive()) return choices[initial].value;
  const filterable = choices.length > 8;
  const labels = choices.map((choice) => ({ ...choice, label: clean(choice.label), hint: choice.hint && clean(choice.hint) }));

  return new Promise<T>((resolve, reject) => {
    const input = process.stdin;
    let filter = '';
    let index = initial;
    let drawn = 0;

    const matching = () =>
      filter ? labels.filter((choice) => choice.label.toLowerCase().includes(filter.toLowerCase())) : labels;

    const render = () => {
      const found = matching();
      index = Math.min(index, Math.max(0, found.length - 1));
      const size = Math.min(8, Math.max(3, rows() - 7));
      const top = Math.min(Math.max(0, index - size + 1), Math.max(0, found.length - size));
      const view = found.slice(top, top + size);
      const column = Math.max(0, ...view.map((choice) => width(choice.label)));
      const out = [`${openMark()}${c.bold(question)}`];
      if (filterable) out.push(`${openBar()}  ${filter ? `${filter}▏` : c.dim('Type to filter…')}`);
      if (top) out.push(`${openBar()}  ${c.dim(`↑ ${top} more above`)}`);
      view.forEach((choice, i) => {
        const active = top + i === index;
        const hint = choice.hint && (active || options.hints === 'all') ? `  ${c.dim(choice.hint)}` : '';
        const label = pad(choice.label, options.hints === 'all' ? column : 0);
        out.push(`${openBar()}  ${active ? c.green('●') : c.dim('○')} ${active ? c.bold(label) : c.dim(label)}${hint}`);
      });
      if (!found.length) out.push(`${openBar()}  ${c.dim('Nothing matches. Backspace to clear.')}`);
      const below = found.length - top - view.length;
      if (below > 0) out.push(`${openBar()}  ${c.dim(`↓ ${below} more below`)}`);
      out.push(`${rail ? c.accent('└') : ' '}  ${c.dim('↑↓ to move · enter to choose · esc to leave')}`);
      const max = columns() - 1;
      write(`${drawn ? `\u001b[${drawn}A` : ''}${out.map((l) => `\u001b[2K${fit(l, max)}`).join('\n')}\n\u001b[0J`);
      drawn = out.length;
    };

    const done = (chosen: Choice<T> | null, escaped = false) => {
      input.off('keypress', onKey);
      if (input.isTTY) input.setRawMode(false);
      input.pause();
      erase(drawn);
      showCursor();
      cursorHidden = false;
      if (!chosen) {
        reject(new Cancelled(escaped));
        return;
      }
      if (!options.quiet) settled(question, chosen.label);
      resolve(chosen.value);
    };

    const onKey = (typed: string | undefined, key: readline.Key | undefined) => {
      if (!key) return;
      const count = matching().length;
      const letters = filterable && typed && !key.ctrl && !key.meta && typed >= ' ' && typed !== '\u007f';
      if ((key.ctrl && key.name === 'c') || key.name === 'escape') return done(null, key.name === 'escape');
      if (key.name === 'return' || key.name === 'enter') {
        const chosen = matching()[index];
        return chosen ? done(chosen) : undefined;
      }
      if (key.name === 'up' || (!filterable && key.name === 'k')) index = count ? (index - 1 + count) % count : 0;
      else if (key.name === 'down' || key.name === 'tab' || (!filterable && key.name === 'j'))
        index = count ? (index + 1) % count : 0;
      else if (key.name === 'backspace' && filterable) filter = filter.slice(0, -1);
      else if (letters) {
        filter += typed;
        index = 0;
      } else if (key.sequence && /^[1-9]$/.test(key.sequence) && Number(key.sequence) <= count)
        index = Number(key.sequence) - 1;
      else return;
      render();
    };

    readline.emitKeypressEvents(input);
    if (input.isTTY) input.setRawMode(true);
    input.resume();
    input.on('keypress', onKey);
    hideCursor();
    cursorHidden = true;
    render();
  });
}

export async function confirm(question: string, defaultYes = true): Promise<boolean> {
  return select(question, [
    { label: 'Yes', value: true },
    { label: 'No', value: false },
  ], { initial: defaultYes ? 0 : 1 });
}

/** `pk_test_abcd…wxyz`: enough to recognise a key without showing it. */
export function maskKey(key: string): string {
  const match = /^(pk_(?:test|live)_)(.+)$/.exec(key);
  if (!match) return '••••';
  const rest = match[2];
  return rest.length <= 8 ? `${match[1]}••••` : `${match[1]}${rest.slice(0, 4)}…${rest.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Light or dark terminal
// ---------------------------------------------------------------------------

/**
 * Asks the terminal for its background colour, so the wordmark reads on white
 * too. Every terminal answers the second question (what are you?), so the
 * wait ends there even when the first is unknown. Skipped over SSH, where a
 * late answer could land in a prompt.
 */
async function detectBackground(): Promise<void> {
  const env = process.env;
  if (!interactive() || env.COLORFGBG || env.SSH_CONNECTION || env.NO_COLOR || env.TERM === 'dumb') return;
  const input = process.stdin;
  await new Promise<void>((resolve) => {
    let answer = '';
    const finish = () => {
      clearTimeout(timer);
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      const match = /\]11;rgba?:([0-9a-f]+)\/([0-9a-f]+)\/([0-9a-f]+)/i.exec(answer);
      if (match) {
        const [r, g, b] = match.slice(1).map((v) => parseInt(v, 16) / (16 ** v.length - 1));
        setLight(0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5);
      }
      resolve();
    };
    const onData = (data: Buffer) => {
      answer += data.toString('latin1');
       
      if (/\u001b\[\?[0-9;]*c/.test(answer)) finish();
    };
    const timer = setTimeout(finish, 250);
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
    write('\u001b]11;?\u0007\u001b[c');
  });
}
