/**
 * Terminal output and prompts for the CLI, with no dependencies. Colour is
 * off when stdout is not a terminal or NO_COLOR is set. Prompts read from
 * stdin; when stdin is not a terminal (CI, piped) they take their default.
 */
import * as readline from 'node:readline';

const useColor = !!process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== 'dumb';
const paint = (open: number, close: number) => (text: string) =>
  useColor ? `\u001b[${open}m${text}\u001b[${close}m` : text;

export const c = {
  bold: paint(1, 22),
  dim: paint(2, 22),
  red: paint(31, 39),
  green: paint(32, 39),
  yellow: paint(33, 39),
  blue: paint(34, 39),
  cyan: paint(36, 39),
};

export const interactive = (): boolean => !!process.stdin.isTTY && !!process.stdout.isTTY;

export const log = (line = ''): void => {
  process.stdout.write(`${line}\n`);
};
export const ok = (text: string, detail?: string): void =>
  log(`  ${c.green('✓')} ${text}${detail ? `  ${c.dim(detail)}` : ''}`);
export const info = (text: string): void => log(`  ${c.dim(text)}`);
export const warn = (text: string): void => log(`  ${c.yellow('!')} ${text}`);
export const fail = (text: string): void => log(`  ${c.red('✗')} ${text}`);
export const step = (title: string): void => {
  log();
  log(`  ${c.bold(title)}`);
};

/** Thrown when the person presses Ctrl+C or Esc in a prompt. */
export class Cancelled extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'Cancelled';
  }
}

/** One line of text. `secret` hides what is typed (an API key). */
export async function ask(
  question: string,
  options: { default?: string; secret?: boolean; validate?: (value: string) => string | null } = {}
): Promise<string> {
  if (!interactive()) {
    const value = options.default ?? '';
    const problem = options.validate?.(value);
    if (problem) throw new Error(`${question}: ${problem}`);
    return value;
  }
  for (;;) {
    const hint = options.default ? c.dim(` (${options.default})`) : '';
    const answer = (await readLine(`  ${c.cyan('?')} ${question}${hint} `, !!options.secret)).trim();
    const value = answer || options.default || '';
    const problem = options.validate?.(value);
    if (!problem) return value;
    log(`    ${c.red(problem)}`);
  }
}

function readLine(prompt: string, secret: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    if (secret) {
      // Echo a dot per character instead of the key itself.
      const out = rl as unknown as { _writeToOutput: (s: string) => void };
      out._writeToOutput = (s: string) => {
        if (!muted) process.stdout.write(s);
        else if (s.includes('\n') || s.includes('\r')) process.stdout.write('\n');
        else process.stdout.write(c.dim('•'.repeat(s.length)));
      };
    }
    rl.on('SIGINT', () => {
      rl.close();
      process.stdout.write('\n');
      reject(new Cancelled());
    });
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = secret;
  });
}

export interface Choice<T> {
  label: string;
  value: T;
  hint?: string;
}

/** Pick one with the arrow keys (or a number), Enter to confirm. */
export async function select<T>(question: string, choices: Choice<T>[], initial = 0): Promise<T> {
  if (!choices.length) throw new Error(`${question}: nothing to choose from`);
  if (!interactive()) return choices[initial].value;

  return new Promise<T>((resolve, reject) => {
    const input = process.stdin;
    let index = initial;
    let drawn = 0;

    const render = () => {
      if (drawn) process.stdout.write(`\u001b[${drawn}A\u001b[0J`);
      const lines = [`  ${c.cyan('?')} ${question} ${c.dim('(↑/↓, Enter)')}`];
      choices.forEach((choice, i) => {
        const active = i === index;
        const pointer = active ? c.cyan('›') : ' ';
        const label = active ? c.bold(choice.label) : choice.label;
        lines.push(`    ${pointer} ${label}${choice.hint ? `  ${c.dim(choice.hint)}` : ''}`);
      });
      process.stdout.write(`${lines.join('\n')}\n`);
      drawn = lines.length;
    };

    const done = (cancelled: boolean) => {
      input.off('keypress', onKey);
      if (input.isTTY) input.setRawMode(false);
      input.pause();
      process.stdout.write(`\u001b[${drawn}A\u001b[0J`);
      if (cancelled) {
        reject(new Cancelled());
        return;
      }
      log(`  ${c.green('✓')} ${question} ${c.dim('·')} ${choices[index].label}`);
      resolve(choices[index].value);
    };

    const onKey = (_: string, key: readline.Key | undefined) => {
      if (!key) return;
      if ((key.ctrl && key.name === 'c') || key.name === 'escape') return done(true);
      if (key.name === 'up' || key.name === 'k') index = (index - 1 + choices.length) % choices.length;
      else if (key.name === 'down' || key.name === 'j' || key.name === 'tab')
        index = (index + 1) % choices.length;
      else if (key.name === 'return' || key.name === 'enter') return done(false);
      else if (key.sequence && /^[1-9]$/.test(key.sequence) && Number(key.sequence) <= choices.length)
        index = Number(key.sequence) - 1;
      else return;
      render();
    };

    readline.emitKeypressEvents(input);
    if (input.isTTY) input.setRawMode(true);
    input.resume();
    input.on('keypress', onKey);
    render();
  });
}

export async function confirm(question: string, defaultYes = true): Promise<boolean> {
  return select(question, [
    { label: defaultYes ? 'Yes' : 'No', value: defaultYes },
    { label: defaultYes ? 'No' : 'Yes', value: !defaultYes },
  ]);
}

/** `pk_test_abcd…wxyz`: enough to recognise a key without showing it. */
export function maskKey(key: string): string {
  const match = /^(pk_(?:test|live)_)(.+)$/.exec(key);
  if (!match) return '••••';
  const rest = match[2];
  return rest.length <= 8 ? `${match[1]}••••` : `${match[1]}${rest.slice(0, 4)}…${rest.slice(-4)}`;
}
