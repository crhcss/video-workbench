/** Local-only settings. Secrets never go into the repo. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.VIDEO_WORKBENCH_DATA || path.join(ROOT, 'data');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');

const DEFAULTS = {
  text: { provider: '', endpoint: '', model: '', key: '' },
  image: { provider: '', endpoint: '', model: '', key: '' },
  toolOverrideMissing: false,
};

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function loadSettings() {
  ensureDir();
  if (!fs.existsSync(SETTINGS_PATH)) return structuredClone(DEFAULTS);
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
    return {
      text: { ...DEFAULTS.text, ...(raw.text || {}) },
      image: { ...DEFAULTS.image, ...(raw.image || {}) },
      toolOverrideMissing: !!raw.toolOverrideMissing,
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function saveSettings(next) {
  ensureDir();
  const cur = loadSettings();
  const merged = {
    text: { ...cur.text, ...(next.text || {}) },
    image: { ...cur.image, ...(next.image || {}) },
    toolOverrideMissing: next.toolOverrideMissing !== undefined ? !!next.toolOverrideMissing : cur.toolOverrideMissing,
  };
  // Never log keys
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(merged, null, 2), { mode: 0o600 });
  return publicSettings(merged);
}

/** Safe for API responses — keys masked. */
export function publicSettings(s = loadSettings()) {
  const mask = (k) => (k ? '••••' + String(k).slice(-4) : '');
  return {
    text: {
      provider: s.text.provider || '',
      endpoint: s.text.endpoint || '',
      model: s.text.model || '',
      keySet: !!s.text.key,
      keyMasked: mask(s.text.key),
    },
    image: {
      provider: s.image.provider || '',
      endpoint: s.image.endpoint || '',
      model: s.image.model || '',
      keySet: !!s.image.key,
      keyMasked: mask(s.image.key),
    },
    toolOverrideMissing: !!s.toolOverrideMissing,
  };
}

export function textConfigured(s = loadSettings()) {
  return !!(s.text.endpoint && s.text.model && s.text.key);
}

export function imageConfigured(s = loadSettings()) {
  return !!(s.image.endpoint && s.image.model && s.image.key);
}

export { DATA_DIR, ROOT };
