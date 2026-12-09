#!/usr/bin/env bash
# Type-checks the Pocketsflow processor inside a fresh Open SaaS checkout
# (with Pocketsflow selected) and runs the runtime test: checkout, credits,
# subscription lifecycle, retries, signatures, moved subscribers, revenue.
# Wasp's generated modules are replaced by the small stubs in ./stubs.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
git clone -q --depth 1 https://github.com/wasp-lang/open-saas.git "$WORK/open-saas"
APP="$WORK/open-saas/template/app"
mkdir -p "$WORK/check" && cd "$WORK/check"
cp -r "$APP/src" "$APP/schema.prisma" .
cp -r "$HERE/../src/payment/pocketsflow" src/payment/
sed -i.bak 's#^import { stripePaymentProcessor } from "./stripe/paymentProcessor";#import { pocketsflowPaymentProcessor } from "./pocketsflow/paymentProcessor";#; s#^export const paymentProcessor: PaymentProcessor = stripePaymentProcessor;#export const paymentProcessor: PaymentProcessor = pocketsflowPaymentProcessor;#; s#| "paddle";#| "paddle" | "pocketsflow";#' src/payment/paymentProcessor.ts
cp -r "$HERE/stubs" "$HERE/tsconfig.json" "$HERE/tsconfig.rt.json" "$HERE/run-test.ts" .
echo '{ "name": "check", "private": true, "type": "module" }' > package.json
npm i -s --no-audit --no-fund typescript@5 tsx@4 zod@4 express@4 @types/express@4 @types/node@22 prisma@6 @prisma/client@6 stripe@18.1.0 "pocketsflow@${POCKETSFLOW_SDK:-^3.23.0}"
npx prisma generate --schema schema.prisma >/dev/null
npx tsc -p . && echo "type-check: ok"
npx tsx --tsconfig tsconfig.rt.json run-test.ts
