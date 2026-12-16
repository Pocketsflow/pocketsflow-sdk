# Notes for coding agents

- License endpoints are public: `POST https://api.pocketsflow.com/licenses/{activate,validate,deactivate}`
  with `{ productId, licenseKey, instanceId }`. Never put a `pk_` key in shipped software.
- They answer `{ valid, code, message }` on 2xx and 4xx alike; only 429 and 5xx are real errors.
- Use one stable `instanceId` per machine so re-activating uses no extra seat.
- Validate on launch; allow a short offline grace period from the last good check.
- Docs: https://docs.pocketsflow.com/api-reference/license-keys

## Prompt: add this to an existing app

```text
Add Pocketsflow license keys to this app, following
https://github.com/Pocketsflow/pocketsflow-sdk/tree/main/examples/license-keys-node
1. A license screen where the user pastes a key; call POST /licenses/activate with
   { productId: "<my product id>", licenseKey, instanceId: <stable per-machine id>, instanceName: <device name> }.
2. On launch call POST /licenses/validate with the saved key + instanceId. Lock the paid
   features when valid is false; show a message per code (license_not_found,
   license_disabled, activation_limit_reached, instance_not_found).
3. Keep working offline for 7 days after the last good check.
4. A "Sign out of this device" action that calls POST /licenses/deactivate.
No API key in the app. Base URL https://api.pocketsflow.com.
```

## Plugin

Claude Code: `/plugin marketplace add Pocketsflow/pocketsflow-sdk` then `/plugin install pocketsflow@pocketsflow` adds the `add-payments` skill and the Pocketsflow MCP server.
