/** Local-only settings. Secrets never go into the repo. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.VIDEO_WORKBENCH_DATA || path.join(ROOT, 'data');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');

const LEGACY_TEXT = { provider: '', endpoint: '', model: '', key: '' };
const LEGACY_IMAGE = { provider: '', endpoint: '', model: '', key: '' };

const DEFAULTS = {
  text: { ...LEGACY_TEXT },
  image: { ...LEGACY_IMAGE },
  providers: [],
  toolOverrideMissing: false,
};

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function normalizeProvider(raw, fallback = {}) {
  const models = Array.isArray(raw.models)
    ? raw.models.map(m => String(m || '').trim()).filter(Boolean)
    : [];
  return {
    id: String(raw.id || fallback.id || ''),
    name: String(raw.name || fallback.name || ''),
    type: raw.type === 'image' ? 'image' : 'text',
    endpoint: String(raw.endpoint ?? fallback.endpoint ?? '').trim(),
    models,
    key: typeof raw.key === 'string' ? raw.key : String(fallback.key || ''),
    isDefault: !!raw.isDefault,
  };
}

/** 合并提供商配置；空 key 视为沿用已保存密钥，避免前端拿到或回传密钥。 */
function mergeProviders(incoming, current) {
  const curById = new Map((current || []).map(p => [p.id, p]));
  const list = (incoming || []).map(p => {
    const prev = curById.get(p.id);
    const next = normalizeProvider(p, prev || {});
    if (!next.key && prev) next.key = prev.key;
    return next;
  });
  const seen = new Map();
  for (const p of list) {
    if (!p.id) p.id = 'p_' + Math.random().toString(36).slice(2, 10);
    if (seen.has(p.id)) p.id = 'p_' + Math.random().toString(36).slice(2, 10);
    seen.set(p.id, true);
  }
  return list;
}

/** 用默认提供商同步旧版 text/image 字段，保持生成与工具检查链路不变。无默认时返回空覆盖。 */
function syncLegacy(providers) {
  const text = {};
  const image = {};
  for (const p of providers) {
    if (!p.isDefault || !p.models.length) continue;
    const base = { provider: p.name, endpoint: p.endpoint, model: p.models[0], key: p.key };
    if (p.type === 'text') Object.assign(text, base);
    else Object.assign(image, base);
  }
  return { text, image };
}

export function loadSettings() {
  ensureDir();
  if (!fs.existsSync(SETTINGS_PATH)) return structuredClone(DEFAULTS);
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
    const providers = Array.isArray(raw.providers) ? raw.providers.map(p => normalizeProvider(p)) : [];
    return {
      text: { ...LEGACY_TEXT, ...(raw.text || {}) },
      image: { ...LEGACY_IMAGE, ...(raw.image || {}) },
      providers,
      toolOverrideMissing: !!raw.toolOverrideMissing,
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function saveSettings(next) {
  ensureDir();
  const cur = loadSettings();
  const providers = next.providers !== undefined
    ? mergeProviders(next.providers, cur.providers)
    : cur.providers;
  const legacy = syncLegacy(providers, cur);
  const merged = {
    text: { ...cur.text, ...(next.text || {}), ...legacy.text },
    image: { ...cur.image, ...(next.image || {}), ...legacy.image },
    providers,
    toolOverrideMissing: next.toolOverrideMissing !== undefined ? !!next.toolOverrideMissing : cur.toolOverrideMissing,
  };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(merged, null, 2), { mode: 0o600 });
  return publicSettings(merged);
}

const mask = (k) => (k ? '••••' + String(k).slice(-4) : '');

/** Safe for API responses — keys masked. */
export function publicSettings(s = loadSettings()) {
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
    providers: (s.providers || []).map(p => ({
      id: p.id,
      name: p.name,
      type: p.type,
      endpoint: p.endpoint,
      models: p.models.slice(),
      keySet: !!p.key,
      keyMasked: mask(p.key),
      isDefault: !!p.isDefault,
    })),
    toolOverrideMissing: !!s.toolOverrideMissing,
  };
}

export function textConfigured(s = loadSettings()) {
  return !!(s.text.endpoint && s.text.model && s.text.key);
}

export function imageConfigured(s = loadSettings()) {
  return !!(s.image.endpoint && s.image.model && s.image.key);
}

/** 按提供商 id + 模型名解析文本模型配置，密钥只在服务端使用。 */
export function resolveTextConfig(providerId, modelName, s = loadSettings()) {
  const provider = providerId && (s.providers || []).find(p => p.id === providerId && p.type === 'text');
  if (provider) {
    return {
      provider: provider.name,
      endpoint: provider.endpoint,
      key: provider.key,
      model: String(modelName || provider.models[0] || '').trim(),
    };
  }
  return { ...s.text, model: String(modelName || s.text.model || '').trim() };
}

export { DATA_DIR, ROOT };
