// License checks for software you ship (desktop app, CLI, plugin, game).
// Calls the public license endpoints: no API key, nothing secret in your app.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";

const API = process.env.POCKETSFLOW_API_URL || "https://api.pocketsflow.com";
const CONFIG = JSON.parse(readFileSync(new URL("../license.config.json", import.meta.url), "utf8"));
const PRODUCT_ID = CONFIG.productId; // public: it's in your checkout link anyway
// Where the activation is remembered. Use your app's data folder in real apps.
const STATE_FILE = process.env.LICENSE_FILE || join(process.cwd(), ".license.json");
// How long the app keeps working without reaching the API (plane, firewall).
const OFFLINE_GRACE_DAYS = 7;

async function call(path, body) {
  const res = await fetch(`${API}/licenses/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ productId: PRODUCT_ID, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  // 2xx and 4xx both answer { valid, code, message, ... }; 429/5xx throw.
  if (res.status === 429 || res.status >= 500) throw new Error(`License server answered ${res.status}`);
  return res.json();
}

function readState() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8"));
  } catch {
    return null;
  }
}

/** One stable id per machine, so re-activating the same machine uses no extra seat. */
function machineId() {
  const h = createHash("sha256").update(`${hostname()}:${process.platform}`).digest("hex");
  return `m_${h.slice(0, 32)}`;
}

/** The user typed a key: take one activation seat for this machine. */
export async function activate(licenseKey) {
  const result = await call("activate", {
    licenseKey: licenseKey.trim(),
    instanceId: machineId(),
    instanceName: hostname(),
  });
  if (result.valid) {
    writeFileSync(
      STATE_FILE,
      JSON.stringify({ licenseKey: licenseKey.trim(), instanceId: result.instance?.id ?? machineId(), checkedAt: new Date().toISOString() }, null, 2),
    );
  }
  return result;
}

/**
 * Call on every launch. Valid when the server says so, or when the server
 * can't be reached and the last good check is younger than the grace period.
 */
export async function check() {
  const state = readState();
  if (!state) return { valid: false, code: "not_activated", message: "Enter your license key." };
  try {
    const result = await call("validate", { licenseKey: state.licenseKey, instanceId: state.instanceId });
    if (result.valid) writeFileSync(STATE_FILE, JSON.stringify({ ...state, checkedAt: new Date().toISOString() }, null, 2));
    // A refunded or disputed order's key stops validating by itself.
    return result;
  } catch (error) {
    const ageDays = (Date.now() - Date.parse(state.checkedAt)) / 86_400_000;
    if (ageDays <= OFFLINE_GRACE_DAYS) return { valid: true, offline: true, code: null, message: "Offline: using the last check." };
    return { valid: false, code: "offline_too_long", message: `Can't reach the license server: ${error.message}` };
  }
}

/** Free this machine's seat (e.g. "Sign out of this device"). */
export async function deactivate() {
  const state = readState();
  if (!state) return { valid: false, code: "not_activated", message: "Not activated." };
  const result = await call("deactivate", { licenseKey: state.licenseKey, instanceId: state.instanceId });
  rmSync(STATE_FILE, { force: true });
  return result;
}

