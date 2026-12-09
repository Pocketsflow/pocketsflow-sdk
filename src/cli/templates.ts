/**
 * The files `pocketsflow init` writes into an app: a checkout route that
 * opens a Pocketsflow checkout for the product, and a webhook route that
 * checks each event's signature. Short on purpose: the developer reads them.
 */
import * as path from 'node:path';
import type { Project } from './project';

export interface GeneratedFile {
  /** Path relative to the app root, with forward slashes. */
  path: string;
  content: string;
}

export interface Generated {
  files: GeneratedFile[];
  /** Lines to print when the developer still has to wire something by hand. */
  wiring?: string[];
}

const HEADER = 'Made by `npx pocketsflow init`. Yours to edit.';

const EVENT_TYPE_TS = `type PocketsflowEvent = WebhookEventPayload & {
  order?: { id: string };
  product?: { id: string };
  customer?: { email?: string };
  subscriptionCustomer?: { active: boolean; status: string };
};
`;

/** What to do on each event: the part every app fills in. */
function eventSwitch(indent: string): string {
  const lines = [
    'switch (event.type) {',
    '  case "order.completed":',
    '    // Paid. Give access to event.clientReferenceId (the ?ref= sent to the',
    '    // checkout route) or event.customer.email.',
    '    console.log("Pocketsflow: paid", event.order?.id, event.customer?.email);',
    '    break;',
    '  case "order.refunded":',
    '    // Refunded: take that access back.',
    '    break;',
    '  case "customer.subscription.created":',
    '  case "customer.subscription.updated":',
    '  case "customer.subscription.deleted":',
    '    // Subscriptions: access follows event.subscriptionCustomer.active.',
    '    break;',
    '}',
  ];
  return lines.map((line) => indent + line).join('\n');
}

const CHECKOUT_DOC = `/**
 * Opens a Pocketsflow checkout for your product. Link a "Buy" button here.
 * ?ref=<your user id> comes back on the webhook as clientReferenceId; in your
 * app, take the user id from your session instead of the query string.
 * ${HEADER}
 */`;

const WEBHOOK_DOC = `/**
 * Pocketsflow sends each payment, refund and subscription change here, signed
 * with POCKETSFLOW_WEBHOOK_SECRET. Anything that fails the check is refused.
 * Retries reuse event.id: skip an id you have already handled.
 * ${HEADER}
 */`;

function nextApp(project: Project): Generated {
  const ext = project.typescript ? 'ts' : 'js';
  const base = path.posix.join(project.srcDir, 'app', 'api');
  const ts = project.typescript;
  const checkout = `import { Pocketsflow } from "pocketsflow";

${CHECKOUT_DOC}
export async function GET(req${ts ? ': Request' : ''}) {
  const url = new URL(req.url);
  const pocketsflow = new Pocketsflow({ apiKey: process.env.POCKETSFLOW_API_KEY ?? "" });
  const session = await pocketsflow.checkout.create({
    productId: process.env.POCKETSFLOW_PRODUCT_ID ?? "",
    clientReferenceId: url.searchParams.get("ref") ?? undefined,
    successUrl: \`\${url.origin}/?paid=1\`,
    cancelUrl: \`\${url.origin}/\`,
  });
  return Response.redirect(session.url, 303);
}
`;
  const webhook = `import { constructWebhookEvent${ts ? ', type WebhookEventPayload' : ''} } from "pocketsflow";

${ts ? `${EVENT_TYPE_TS}\n` : ''}${WEBHOOK_DOC}
export async function POST(req${ts ? ': Request' : ''}) {
  const raw = await req.text(); // the exact bytes, before any JSON parsing
  let event${ts ? ': PocketsflowEvent' : ''};
  try {
    event = constructWebhookEvent${ts ? '<PocketsflowEvent>' : ''}(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

${eventSwitch('  ')}
  return Response.json({ received: true });
}
`;
  return {
    files: [
      { path: `${base}/checkout/route.${ext}`, content: checkout },
      { path: `${base}/pocketsflow/webhook/route.${ext}`, content: webhook },
    ],
  };
}

function nextPages(project: Project): Generated {
  const ext = project.typescript ? 'ts' : 'js';
  const base = path.posix.join(project.srcDir, 'pages', 'api');
  const ts = project.typescript;
  const types = ts ? 'import type { NextApiRequest, NextApiResponse } from "next";\n' : '';
  const sig = ts ? 'req: NextApiRequest, res: NextApiResponse' : 'req, res';
  const checkout = `${types}import { Pocketsflow } from "pocketsflow";

${CHECKOUT_DOC}
export default async function handler(${sig}) {
  const origin = \`\${req.headers["x-forwarded-proto"] ?? "http"}://\${req.headers.host}\`;
  const ref = typeof req.query.ref === "string" ? req.query.ref : undefined;
  const pocketsflow = new Pocketsflow({ apiKey: process.env.POCKETSFLOW_API_KEY ?? "" });
  const session = await pocketsflow.checkout.create({
    productId: process.env.POCKETSFLOW_PRODUCT_ID ?? "",
    clientReferenceId: ref,
    successUrl: \`\${origin}/?paid=1\`,
    cancelUrl: \`\${origin}/\`,
  });
  res.redirect(303, session.url);
}
`;
  const webhook = `${types}import { constructWebhookEvent${ts ? ', type WebhookEventPayload' : ''} } from "pocketsflow";

// The signature covers the exact bytes, so Next.js must not parse the body.
export const config = { api: { bodyParser: false } };

${ts ? `${EVENT_TYPE_TS}\n` : ''}${WEBHOOK_DOC}
export default async function handler(${sig}) {
  if (req.method !== "POST") return res.status(405).end();
  const chunks${ts ? ': Buffer[]' : ''} = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8");

  let event${ts ? ': PocketsflowEvent' : ''};
  try {
    event = constructWebhookEvent${ts ? '<PocketsflowEvent>' : ''}(raw, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return res.status(400).send("Bad signature");
  }

${eventSwitch('  ')}
  res.json({ received: true });
}
`;
  return {
    files: [
      { path: `${base}/checkout.${ext}`, content: checkout },
      { path: `${base}/pocketsflow/webhook.${ext}`, content: webhook },
    ],
  };
}

function express(project: Project): Generated {
  const ts = project.typescript;
  const esm = ts || project.esm;
  const ext = ts ? 'ts' : esm ? 'js' : 'cjs';
  const file = path.posix.join(project.srcDir, `pocketsflow.${ext}`);
  const imports = esm
    ? `import express${ts ? ', { type Request, type Response }' : ''} from "express";
import { Pocketsflow, constructWebhookEvent${ts ? ', type WebhookEventPayload' : ''} } from "pocketsflow";`
    : `const express = require("express");
const { Pocketsflow, constructWebhookEvent } = require("pocketsflow");`;
  const req = ts ? 'req: Request, res: Response' : 'req, res';
  const content = `${imports}

${ts ? `${EVENT_TYPE_TS}\n` : ''}/** Pocketsflow checkout + webhook routes. ${HEADER} */
${esm ? 'export ' : ''}const pocketsflowRouter = express.Router();

${CHECKOUT_DOC}
pocketsflowRouter.get("/api/checkout", async (${req}) => {
  const origin = \`\${req.protocol}://\${req.get("host")}\`;
  const pocketsflow = new Pocketsflow({ apiKey: process.env.POCKETSFLOW_API_KEY ?? "" });
  const session = await pocketsflow.checkout.create({
    productId: process.env.POCKETSFLOW_PRODUCT_ID ?? "",
    clientReferenceId: typeof req.query.ref === "string" ? req.query.ref : undefined,
    successUrl: \`\${origin}/?paid=1\`,
    cancelUrl: \`\${origin}/\`,
  });
  res.redirect(303, session.url);
});

${WEBHOOK_DOC}
pocketsflowRouter.post("/api/pocketsflow/webhook", express.raw({ type: "*/*" }), (${req}) => {
  let event${ts ? ': PocketsflowEvent' : ''};
  try {
    event = constructWebhookEvent${ts ? '<PocketsflowEvent>' : ''}(req.body, req.headers, process.env.POCKETSFLOW_WEBHOOK_SECRET ?? "");
  } catch {
    return res.status(400).send("Bad signature");
  }

${eventSwitch('  ')}
  res.json({ received: true });
});
${esm ? '' : '\nmodule.exports = { pocketsflowRouter };\n'}`;
  const importLine = esm
    ? `import { pocketsflowRouter } from "./${path.posix.basename(file).replace(/\.ts$/, '.js')}";`
    : `const { pocketsflowRouter } = require("./${path.posix.basename(file)}");`;
  return {
    files: [{ path: file, content }],
    wiring: [
      'Mount it in your Express app, before express.json():',
      `  ${importLine}`,
      '  app.use(pocketsflowRouter);',
    ],
  };
}

export function generate(project: Project): Generated {
  switch (project.framework) {
    case 'next-app':
      return nextApp(project);
    case 'next-pages':
      return nextPages(project);
    case 'express':
      return express(project);
    default:
      return {
        files: [],
        wiring: [
          'No framework found: add a checkout link and a webhook route by hand.',
          'Guide: https://docs.pocketsflow.com/developers/quickstart',
        ],
      };
  }
}
