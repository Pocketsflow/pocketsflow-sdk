/**
 * Browser sign-in for the CLI: OAuth 2.1 authorization code + PKCE with a
 * loopback redirect (RFC 8252), like `gh auth login`. The person approves in
 * the dashboard; the API hands this process, and only this process, a new
 * API key for the project.
 */
import { spawn } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';

export const CLI_CLIENT_ID = 'pocketsflow-cli';
const TIMEOUT_MS = 10 * 60 * 1000;

export interface SignInResult {
  apiKey: string;
  mode: 'test' | 'live';
  scopes: string[];
}

export interface SignInOptions {
  apiUrl: string;
  mode: 'test' | 'live';
  /** Called with the URL once the browser should open (print it too). */
  onOpen: (url: string) => void;
  /** Test hook: skip launching a browser. */
  openBrowser?: (url: string) => void;
}

/** Whether this API knows the CLI client yet (older APIs answer 400). */
export async function browserSignInAvailable(apiUrl: string): Promise<boolean> {
  const { url } = authorizeUrl(apiUrl, 'http://127.0.0.1:9/callback', 'x'.repeat(43), 'probe', 'test');
  try {
    const res = await fetch(url, { redirect: 'manual' });
    return res.status === 302 || res.status === 303;
  } catch {
    return false;
  }
}

function authorizeUrl(apiUrl: string, redirectUri: string, challenge: string, state: string, mode: string) {
  const url = new URL('/oauth/authorize', apiUrl);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: CLI_CLIENT_ID,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    scope: 'read write',
    key_mode: mode,
  }).toString();
  return { url: url.toString() };
}

export async function signInWithBrowser(options: SignInOptions): Promise<SignInResult> {
  const verifier = crypto.randomBytes(48).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');

  const server = http.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const port = (server.address() as AddressInfo).port;
  const redirectUri = `http://127.0.0.1:${port}/callback`;

  try {
    const code = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Timed out waiting for the browser (10 minutes). Run the command again.')),
        TIMEOUT_MS
      );
      server.on('request', (req, res) => {
        const url = new URL(req.url ?? '/', redirectUri);
        if (url.pathname !== '/callback') {
          res.writeHead(404).end();
          return;
        }
        if (url.searchParams.get('state') !== state) {
          res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' }).end(page('This sign-in link is not for this terminal', 'Run the command again.'));
          return;
        }
        clearTimeout(timer);
        const error = url.searchParams.get('error');
        if (error) {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page('Cancelled', 'Nothing was connected. You can close this tab.'));
          reject(new Error(error === 'access_denied' ? 'You cancelled in the browser.' : error));
          return;
        }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page('You’re signed in', 'Go back to your terminal to finish. You can close this tab.'));
        resolve(url.searchParams.get('code') ?? '');
      });
      const { url } = authorizeUrl(options.apiUrl, redirectUri, challenge, state, options.mode);
      options.onOpen(url);
      (options.openBrowser ?? openBrowser)(url);
    });

    const res = await fetch(new URL('/oauth/token', options.apiUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CLI_CLIENT_ID,
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }).toString(),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof body.api_key !== 'string') {
      throw new Error(String(body.error_description ?? body.error ?? `Sign-in failed (HTTP ${res.status}).`));
    }
    return {
      apiKey: body.api_key,
      mode: body.key_mode === 'live' ? 'live' : 'test',
      scopes: String(body.scope ?? '').split(/\s+/).filter(Boolean),
    };
  } finally {
    server.close();
  }
}

export function openBrowser(url: string): void {
  if (process.env.POCKETSFLOW_NO_BROWSER || process.env.CI) return;
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]]
        : ['xdg-open', [url]];
  try {
    const child = spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true });
    child.on('error', () => undefined); // no browser: the printed link still works
    child.unref();
  } catch {
    // The printed link still works.
  }
}

/** The "PF" monogram (outlined, follows the page's light / dark colours). */
const MONOGRAM = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="5" fill="var(--fg)"/><path transform="translate(12.37 42.85) scale(0.32)" fill="var(--bg)" d="M25.49 -36.67Q25.49 -33.89 26.49 -32.89Q27.49 -31.88 30.96 -31.88H33.3Q38.33 -31.88 41.5 -35.64Q44.68 -39.4 44.68 -46.29L44.63 -46.78Q44.63 -53.71 41.02 -57.67Q37.4 -61.62 31.84 -61.62H30.62Q26.51 -61.62 25.78 -59.62Q25.54 -58.98 25.54 -52.25V-44.82L25.49 -42.97ZM5.52 -2.44Q5.52 -5.81 8.4 -7.79Q11.28 -9.77 11.72 -12.21Q12.4 -16.06 12.4 -34.23Q12.4 -52.39 11.52 -56.03Q10.64 -59.67 9.03 -61.04Q5.52 -63.96 5.52 -64.84V-65.62Q5.52 -67.63 9.18 -68.16Q10.21 -68.31 19.58 -68.31L26.03 -68.41H27.29L31.15 -68.26H35.06Q52.34 -68.26 58.11 -57.57Q60.3 -53.47 60.3 -48.88V-47.51Q60.3 -39.31 54.3 -33.67Q48.29 -28.03 37.35 -27.05Q30.91 -26.46 30.08 -26.07Q26.81 -24.61 26.81 -15.19Q26.81 -10.84 29.83 -8.4Q33.89 -5.13 33.89 -2.88Q33.89 -1.12 30.15 -0.44Q26.42 0.24 19.34 0.24Q5.52 0.24 5.52 -2.44ZM117.19 -59.13V-57.57Q117.19 -53.52 114.41 -53.52Q114.16 -53.52 107.52 -56.84Q100.88 -60.16 95.85 -60.16Q94.19 -60.16 91.92 -58.98Q89.65 -57.81 88.55 -55.79Q87.45 -53.76 87.45 -48.54Q87.45 -38.18 94.48 -38.18Q96.63 -38.18 99.88 -40.06Q103.13 -41.94 103.62 -41.94Q107.38 -41.94 107.38 -33.5Q107.38 -28.86 105.62 -26.95Q104.84 -26.07 103.81 -26.07Q102.79 -26.07 99.93 -27.22Q97.07 -28.37 95.95 -28.37Q91.26 -28.37 88.97 -26.22Q87.4 -24.76 87.4 -20.12Q87.4 -15.48 88.72 -11.11Q90.04 -6.74 91.24 -4.39Q92.43 -2.05 92.43 -2Q92.43 0.59 87.36 0.59L85.7 0.54H83.99Q71.83 0.54 68.56 -0.49Q66.41 -1.17 66.41 -2.98Q66.41 -4.79 69.46 -6.49Q72.51 -8.2 73.05 -10.64Q73.24 -11.57 73.24 -30.88Q73.24 -50.2 72.54 -53.96Q71.83 -57.71 69 -60.62Q66.16 -63.53 66.16 -65.14Q66.16 -66.75 68.65 -67.14Q73.05 -67.87 90.72 -67.87L96 -68.02H101.27L102.98 -67.97Q112.6 -67.97 114.31 -66.85Q117.19 -64.94 117.19 -59.13Z"/></svg>`;

/** The little page the browser lands on after approving. */
function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Pocketsflow</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#0a0a0a;--muted:#666;--line:#eaeaea}
@media (prefers-color-scheme:dark){:root{--bg:#0a0a0a;--fg:#ededed;--muted:#a1a1a1;--line:#2e2e2e}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:15px/1.5 Geist,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(400px,calc(100vw - 32px));border:1px solid var(--line);border-radius:12px;padding:32px;display:flex;flex-direction:column;gap:8px}
h1{margin:0;font-size:20px;font-weight:600;letter-spacing:-.01em}p{margin:0;color:var(--muted)}
.mark{width:36px;height:36px;margin-bottom:8px;display:block}
</style></head><body><main>${MONOGRAM}<h1>${title}</h1><p>${body}</p></main></body></html>`;
}
