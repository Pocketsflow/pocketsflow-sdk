/**
 * Colours and the big "POCKETSFLOW" wordmark. No dependencies.
 *
 * Colour depth follows the terminal: 24-bit where it is announced, 256 or 16
 * colours otherwise, none when stdout is not a terminal or NO_COLOR is set.
 */

type RGB = readonly [number, number, number];
type Depth = 0 | 4 | 8 | 24;

function colorDepth(): Depth {
  const env = process.env;
  if (env.NO_COLOR || env.TERM === 'dumb') return 0;
  if (!process.stdout.isTTY && !env.FORCE_COLOR) return 0;
  if (/truecolor|24bit/i.test(env.COLORTERM ?? '')) return 24;
  if (/^(iTerm\.app|vscode|WezTerm|ghostty|Hyper|WarpTerminal)$/i.test(env.TERM_PROGRAM ?? '')) return 24;
  if (env.WT_SESSION || /kitty|ghostty|alacritty|direct/.test(env.TERM ?? '')) return 24;
  if (/256/.test(env.TERM ?? '') || env.TERM_PROGRAM === 'Apple_Terminal') return 8;
  return 4;
}

export const depth: Depth = colorDepth();
const ESC = '\u001b[';

const paint = (open: string, close: string) => (text: string) =>
  depth && text ? `${ESC}${open}m${text}${ESC}${close}m` : text;

/** Nearest colour of the 6×6×6 cube, for 256-colour terminals. */
const cube = ([r, g, b]: RGB) => {
  const level = (v: number) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.round((v - 35) / 40)));
  return 16 + 36 * level(r) + 6 * level(g) + level(b);
};
const code = (rgb: RGB, basic: string, layer: 38 | 48) =>
  depth === 24 ? `${layer};2;${rgb.join(';')}` : depth === 8 ? `${layer};5;${cube(rgb)}` : basic;

/**
 * Terminals report a light background in COLORFGBG ("0;15"). `setLight` also
 * takes the answer of the background query the banner makes.
 */
let light = /;(7|15)$/.test(process.env.COLORFGBG ?? '');
export const setLight = (value: boolean): void => {
  light = value;
};

const SKY: RGB = [122, 184, 255];
const BRAND: RGB = [0, 114, 245];

export const c = {
  bold: paint('1', '22'),
  dim: paint('2', '22'),
  red: paint('31', '39'),
  green: paint('32', '39'),
  yellow: paint('33', '39'),
  /** The brand blue: links, commands, the active prompt. */
  accent: (text: string) =>
    paint(light ? code(BRAND, '34', 38) : code(SKY, '36', 38), '39')(text),
  /** A filled label: ` pocketsflow init `. */
  tag: (text: string) =>
    depth
      ? `${ESC}${light ? code(BRAND, '44', 48) : code(SKY, '46', 48)};${light ? '97' : '30'}m ${text} ${ESC}39;49m`
      : text,
};

// ---------------------------------------------------------------------------
// The wordmark
// ---------------------------------------------------------------------------

/** Each letter is 10 half-rows; a character is half a column. */
const LETTERS: Record<string, string[]> = {
  P: ['#########..', '##########.', '####...####', '####...####', '##########.', '#########..', '####.......', '####.......', '####.......', '####.......'],
  O: ['..#######..', '.#########.', '####...####', '####...####', '####...####', '####...####', '####...####', '####...####', '.#########.', '..#######..'],
  C: ['..#######..', '.#########.', '####...####', '####...####', '####.......', '####.......', '####...####', '####...####', '.#########.', '..#######..'],
  K: ['####...####', '####..####.', '####.####..', '########...', '#######....', '#######....', '########...', '####.####..', '####..####.', '####...####'],
  E: ['##########', '##########', '####......', '####......', '#########.', '#########.', '####......', '####......', '##########', '##########'],
  T: ['##########', '##########', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...', '...####...'],
  S: ['..########', '.#########', '####......', '####......', '.########.', '.#########', '......####', '......####', '#########.', '########..'],
  F: ['##########', '##########', '####......', '####......', '#########.', '#########.', '####......', '####......', '####......', '####......'],
  L: ['####.....', '####.....', '####.....', '####.....', '####.....', '####.....', '####.....', '####.....', '#########', '#########'],
  W: ['####........####', '####........####', '####........####', '####........####', '####..####..####', '####..####..####', '####..####..####', '####..####..####', '.######..######.', '..####....####..'],
};

const QUADRANTS = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█';
const ROWS = 5;

/** The word as rows of quadrant block characters, slanted half a column a row. */
export function wordmark(word: string): string[] {
  const letters = [...word].map((letter) => LETTERS[letter]);
  const grid = Array.from({ length: ROWS * 2 }, (_, y) => {
    const slant = ' '.repeat(ROWS - 1 - (y >> 1));
    return slant + letters.map((rows) => rows[y]).join('..');
  });
  const width = Math.max(...grid.map((row) => row.length));
  const on = (x: number, y: number) => (grid[y][x] === '#' ? 1 : 0);
  return Array.from({ length: ROWS }, (_, row) => {
    let line = '';
    for (let x = 0; x < width; x += 2) {
      const y = row * 2;
      line += QUADRANTS[on(x, y) | (on(x + 1, y) << 1) | (on(x, y + 1) << 2) | (on(x + 1, y + 1) << 3)];
    }
    return line.trimEnd();
  });
}

const mix = (stops: RGB[], t: number): RGB => {
  const at = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(at), stops.length - 2);
  return [0, 1, 2].map((k) => Math.round(stops[i][k] + (stops[i + 1][k] - stops[i][k]) * (at - i))) as unknown as RGB;
};

/** White (or ink, on a light terminal) into the brand blue, top left to bottom right. */
const gradient = (): RGB[] =>
  light
    ? [[10, 24, 56], [0, 74, 173], BRAND, [64, 148, 255]]
    : [[255, 255, 255], [190, 220, 255], [92, 165, 255], BRAND, [37, 99, 235]];

function shade(line: string, row: number, rows: number, width: number): string {
  if (depth < 8) return depth ? c.accent(line) : line;
  const stops = gradient();
  let out = '';
  let last = '';
  [...line].forEach((char, x) => {
    if (char === ' ') {
      out += char;
      return;
    }
    const t = 0.72 * (rows > 1 ? row / (rows - 1) : 0) + 0.28 * (x / width);
    const open = code(mix(stops, t), '36', 38);
    if (open !== last) out += `${ESC}${open}m`;
    last = open;
    out += char;
  });
  return `${out}${ESC}39m`;
}

/**
 * The banner: wordmark, hairline, version and address. A plain two-word line
 * on terminals too narrow for it.
 */
export function banner(version: string, columns: number): string[] {
  const tagline = 'Sell from your terminal';
  const site = 'pocketsflow.com';
  const rows = wordmark('POCKETSFLOW');
  const width = Math.max(...rows.map((row) => row.length));
  if (columns < width + 4) {
    return [`  ${c.bold('Pocketsflow')} ${c.dim(`v${version}`)}`, `  ${c.dim(tagline)}`];
  }
  const gap = Math.max(2, width - `v${version} · ${tagline}`.length - site.length);
  return [
    ...rows.map((row, i) => `  ${shade(row, i, rows.length, width)}`),
    `  ${c.accent('─'.repeat(width))}`,
    `  ${c.bold(c.accent(`v${version}`))} ${c.dim('·')} ${c.dim(tagline)}${' '.repeat(gap)}${c.accent(site)}`,
  ];
}
