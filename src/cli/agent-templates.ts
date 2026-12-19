import { posix as path } from 'node:path';
import type { PaymentModel } from '../payments';
import { PAYMENT_PATHS } from '../payments';
import type { Project } from './project';
import type { GeneratedFile } from './templates';

export interface Plan {
  model: PaymentModel;
  name: string;
  priceLabel?: string;
  credits?: number;
}

export interface Stack {
  auth: string[];
  database: string[];
  providers: string[];
  clerk: boolean;
  postgres: boolean;
}

const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function preview(plan: Plan) {
  const sub = plan.model === 'subscription';
  const unit = plan.credits ? plan.credits + ' credits' : sub ? 'Subscription' : 'One-time access';
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'">
<title>Pocketsflow · Offline preview</title>
<style>
*{box-sizing:border-box}body{font:17px/1.5 system-ui;color:#162f32;background:#f4f7f6;margin:0;padding:7vh 5%}
main{max-width:32rem;margin:auto;background:white;border:1px solid #dce5e2;padding:clamp(20px,5vw,36px);border-radius:24px;overflow-wrap:anywhere}
header,section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
small{font-size:13px;font-weight:650;color:#075e50;background:#daf5e8;padding:5px 10px;border-radius:20px}
h1{font-size:2.1rem;letter-spacing:-.05em;line-height:1.15;margin:36px 0 10px}
p{color:#4d6265}section{border-top:1px solid #dce5e2;padding:18px 0}
button{border:0;border-radius:10px;background:#075e50;color:white;font:inherit;font-weight:650;padding:14px;width:100%;cursor:pointer}
#again{background:#edf4f1;color:#075e50;margin-top:8px}footer{font-size:14px;text-align:center;margin:20px auto;color:#52686a}
</style>
<main><header><b>Pocketsflow</b><small>Offline simulation</small></header>
<h1>${html(plan.name)}</h1><p>${unit} · ${html(plan.priceLabel || 'Example checkout')}</p>
<section><span>Buyer</span><b>Demo account</b></section>
<section aria-live="polite"><span id="event">Before checkout</span><b id="balance">${
    plan.credits ? '0 credits' : 'No access'
  }</b></section>
<button id="step">Simulate payment →</button><button id="again" hidden>Replay delivery</button></main>
<footer>Local fixtures only · No account or payment required</footer>
<script>
const step = document.getElementById('step'), again = document.getElementById('again');
const label = document.getElementById('event'), balance = document.getElementById('balance');
let stage = 0;
step.onclick = () => {
  stage = (stage + 1) % 3;
  again.hidden = stage !== 1;
  label.textContent = ['Before checkout', 'Verified event', '${sub ? 'Canceled' : 'Refunded'}'][stage];
  balance.textContent = stage === 1 ? '${plan.credits ? unit : 'Active'}' : '${
    plan.credits ? '0 credits' : 'No access'
  }';
  step.textContent = ['Simulate payment →', 'Simulate ${sub ? 'cancellation' : 'refund'}', 'Start again'][stage];
};
again.onclick = () => { label.textContent = 'Duplicate ignored'; };
</script></html>
`;
}

// The durable store is optional. Only emit this adapter for projects already using pg.
const schema = `-- Review and apply to your application database before enabling checkout.
CREATE TABLE pocketsflow_payments (
  scope text NOT NULL, payment_key text NOT NULL, state jsonb,
  PRIMARY KEY (scope, payment_key)
);
CREATE TABLE pocketsflow_events (
  scope text NOT NULL, event_id text NOT NULL,
  PRIMARY KEY (scope, event_id)
);
-- Read active grants by buyer and product. For credits, sum grants minus your
-- separate, atomically recorded usage. Keep test and live scopes separate.
CREATE INDEX pocketsflow_buyer ON pocketsflow_payments (scope, (state->>'buyer'), (state->>'productId'));
`;

function store(project: Project, esm: boolean) {
  return `${esm ? 'import { Pool } from "pg";' : 'const { Pool } = require("pg");'}
${project.typescript ? 'import type { PaymentChange } from "pocketsflow";\n' : ''}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

${esm ? 'export ' : ''}async function apply(scope${project.typescript ? ': string' : ''}, change${
    project.typescript ? ': PaymentChange' : ''
  }) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const inserted = await db.query(
      "INSERT INTO pocketsflow_events VALUES ($1,$2) ON CONFLICT DO NOTHING", [scope, change.eventId]
    );
    if (inserted.rowCount) {
      const key = [scope, change.key];
      await db.query("INSERT INTO pocketsflow_payments VALUES ($1,$2,NULL) ON CONFLICT DO NOTHING", key);
      const result = await db.query(
        "SELECT state FROM pocketsflow_payments WHERE scope=$1 AND payment_key=$2 FOR UPDATE", key
      );
      const next = change.transition(result.rows[0].state);
      if (next) {
        // This row is the grant. Keep additional fulfillment in this transaction.
        await db.query("UPDATE pocketsflow_payments SET state=$3 WHERE scope=$1 AND payment_key=$2", [...key, next]);
      }
    }
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
${esm ? '' : 'module.exports = { apply };\n'}`;
}

export function agentFiles(project: Project, stack: Stack, plan: Plan, verify: string) {
  const ts = project.typescript;
  const app = project.framework === 'next-app';
  const pages = project.framework === 'next-pages';
  const next = app || pages;
  const esm = ts || next || project.esm;
  const ext = ts ? 'ts' : esm ? 'js' : 'cjs';
  const local = next ? './payments' : './payments.' + (ts ? 'js' : ext);
  const files: GeneratedFile[] = [];
  function add(file: string, content: string) {
    files.push({ path: file, content });
  }
  function use(names: string, from: string) {
    return esm ? `import { ${names} } from "${from}";` : `const { ${names} } = require("${from}");`;
  }

  add('pocketsflow/preview.html', preview(plan));
  add('pocketsflow/plan.json', JSON.stringify(plan, null, 2) + '\n');
  add('pocketsflow/verify.cjs', verify);

  if (stack.postgres) {
    add('pocketsflow/schema.sql', schema);
    add('pocketsflow/store.' + ext, store(project, esm));
  }
  const imports = [
    use('Pocketsflow, createPaymentHandlers', 'pocketsflow'),
    ts
      ? 'import type { PaymentOptions' + (stack.postgres ? '' : ', PaymentChange') + ' } from "pocketsflow";'
      : '',
    stack.clerk ? use('auth', '@clerk/nextjs/server') : '',
    stack.postgres ? use('apply', local.replace('payments', 'store')) : '',
  ].filter(Boolean);
  add(
    'pocketsflow/payments.' + ext,
    `${imports.join('\n')}

// Server only. Set to true only after reviewing both adapters and the actual product.
const ready = false;
const buyer${ts ? ': PaymentOptions["buyer"]' : ''} = async (_request${ts ? ': Request' : ''}) => {
  ${
    stack.clerk
      ? 'return (await auth()).userId;'
      : '// Resolve the signed-in buyer from your server session here.\n  return null;'
  }
};
${
  stack.postgres
    ? ''
    : `
const apply${ts ? ': PaymentOptions["apply"]' : ''} = async (_change${ts ? ': PaymentChange' : ''}) => {
  // Lock the payment key and deduplicate eventId in one transaction.
  // Persist _change.transition(current) and fulfill only when it returns a state.
  throw new Error("Connect your payment store before accepting payments");
};
`
}
${esm ? 'export ' : ''}function payments() {
  const { POCKETSFLOW_API_KEY: apiKey, POCKETSFLOW_WEBHOOK_SECRET: webhookSecret,
    POCKETSFLOW_PRODUCT_ID: productId, POCKETSFLOW_ORIGIN: origin } = process.env;
  if (!ready || !apiKey || !webhookSecret || !productId || !origin${
    stack.postgres ? ' || !process.env.DATABASE_URL' : ''
  }) return null;
  const client = new Pocketsflow({ apiKey });
  return createPaymentHandlers({
    model: "${plan.model}", name: ${JSON.stringify(plan.name)},${
      plan.credits ? ' credits: ' + plan.credits + ',' : ''
    }
    checkout: client.checkout, buyer, productId, origin, webhookSecret,
    ${
      stack.postgres
        ? 'apply: change => apply(apiKey.startsWith("pk_test_") ? "test" : "live", change),'
        : 'apply,'
    }
  });
}
${esm ? '' : 'module.exports = { payments };\n'}`
  );

  const routes = Object.keys(PAYMENT_PATHS) as Array<keyof typeof PAYMENT_PATHS>;
  if (next) {
    for (const route of routes) {
      const file = path.join(
        project.srcDir,
        app ? 'app' : 'pages',
        'api/pocketsflow',
        route + (app ? '/route' : '') + '.' + ext
      );
      const from = path.relative(path.dirname(file), 'pocketsflow/payments');
      const get = route === 'pricing';
      add(
        file,
        app
          ? `${use('payments', from)}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function ${get ? 'GET()' : 'POST(request' + (ts ? ': Request' : '') + ')'} {
  const handlers = payments();
  if (!handlers) return new Response("Payment setup incomplete", { status: 503 });
  return handlers.${route}(${get ? '' : 'request'});
}
`
          : `${ts ? 'import type { NextApiRequest, NextApiResponse } from "next";\n' : ''}${use(
              'servePaymentRoute',
              'pocketsflow'
            )}
${use('payments', from)}

export const config = { api: { bodyParser: false } };
export default async function handler(${ts ? 'req: NextApiRequest, res: NextApiResponse' : 'req, res'}) {
  const handlers = payments();
  if (!handlers) return res.status(503).end();
  await servePaymentRoute("${route}", handlers, req, res);
}
`
      );
    }
  } else {
    add(
      'pocketsflow/router.' + ext,
      `${ts ? 'import type { IncomingMessage, ServerResponse } from "node:http";\n' : ''}${use(
        'PAYMENT_PATHS, servePaymentRoute',
        'pocketsflow'
      )}
${use('payments', local)}

// Mount before any body parser. Only the three exact paths are handled.
${esm ? 'export ' : ''}async function pocketsflowRouter(${
        ts ? 'req: IncomingMessage, res: ServerResponse, next?: () => void' : 'req, res, next'
      }) {
  const pathname = (req.url || "").split("?")[0];
  const routes = Object.keys(PAYMENT_PATHS)${ts ? ' as Array<keyof typeof PAYMENT_PATHS>' : ''};
  const route = routes.find(key => PAYMENT_PATHS[key] === pathname);
  if (!route) return next ? next() : res.writeHead(404).end();
  try {
    const handlers = payments();
    if (!handlers) return res.writeHead(503).end();
    await servePaymentRoute(route, handlers, req, res);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}
${esm ? '' : 'module.exports = { pocketsflowRouter };\n'}`
    );
  }
  return files;
}
