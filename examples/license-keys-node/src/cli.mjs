#!/usr/bin/env node
// A tiny app that is locked until a license key is activated.
//   npm start -- activate XXXXX-XXXXX-XXXXX-XXXXX
//   npm start                 # runs the app (checks the license first)
//   npm start -- deactivate   # frees this machine's seat
import { activate, check, deactivate } from "./license.mjs";

const [command, key] = process.argv.slice(2);

const MESSAGES = {
  license_not_found: "That key doesn't exist for this product. Check for typos.",
  license_disabled: "This key was disabled (refund, dispute or by the seller).",
  license_expired: "This key has expired. Renew it to keep using the app.",
  activation_limit_reached: "This key is active on too many devices. Deactivate one first.",
  instance_not_found: "This device isn't activated. Run activate again.",
};

if (command === "activate") {
  if (!key) {
    console.error("Usage: npm start -- activate <license key>");
    process.exit(1);
  }
  const result = await activate(key).catch((error) => ({ valid: false, message: `Can't reach the license server: ${error.message}` }));
  console.log(result.valid ? `Activated (${result.activations}/${result.activationLimit ?? "unlimited"} devices).` : MESSAGES[result.code] ?? result.message);
  process.exit(result.valid ? 0 : 1);
} else if (command === "deactivate") {
  const result = await deactivate();
  console.log(result.valid ? "This device is signed out." : result.message);
} else {
  const result = await check();
  if (!result.valid) {
    console.log(MESSAGES[result.code] ?? result.message);
    console.log("Buy a key, then: npm start -- activate <key>");
    process.exit(1);
  }
  console.log(result.offline ? "Licensed (offline)." : "Licensed.", "Running the app...");
}
