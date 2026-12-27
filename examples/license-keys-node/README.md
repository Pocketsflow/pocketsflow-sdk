# License keys for a desktop app, CLI or plugin (Node.js)

Sell your software with one **license key per sale**. Pocketsflow issues the
key, emails it to the buyer and disables it on refund or dispute. Your app
checks it against three public endpoints: **no API key ships in your app**.

- `src/license.mjs`: `activate(key)` takes one device seat, `check()` runs on
  every launch (with a 7-day offline grace), `deactivate()` frees the seat.
- `src/cli.mjs`: a tiny app that stays locked until a key is activated.
- `scripts/setup.mjs`: creates the product with keys on (3 devices per key).

Zero runtime dependencies: plain `fetch`, so it ports to Electron, Tauri, VS
Code extensions, Raycast, Obsidian or any language.

Test payments work right after you sign up, with no payouts setup: pay with
`4242 4242 4242 4242`. Set up **Payouts** in the dashboard before you take
real payments.

## Run it

```bash
npx degit Pocketsflow/pocketsflow-sdk/examples/license-keys-node my-app
cd my-app && npm install
cp .env.example .env          # pk_test_ key, only for setup
npm run setup                 # creates the product, prints a test checkout link
```

Buy it with the test card `4242 4242 4242 4242`. The key is in the receipt
email and in My purchases. Then:

```bash
npm start -- activate XXXXX-XXXXX-XXXXX-XXXXX
npm start                     # "Licensed. Running the app..."
npm start -- deactivate
```

## What the answers mean

Every call answers `{ valid, code, message, activations, activationLimit, expiresAt }`.

| `code` | Tell the user |
| --- | --- |
| `license_not_found` | Wrong key (or a key of another product) |
| `license_disabled` | Refunded, disputed, or disabled by you |
| `license_expired` | The key ran out: renew it (`licenses.extend()`) |
| `activation_limit_reached` | Too many devices: deactivate one |
| `instance_not_found` | This device isn't activated |

Guide: https://docs.pocketsflow.com/api-reference/license-keys ·
Coding-agent prompts: [AGENTS.md](./AGENTS.md)
