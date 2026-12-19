/** 从用户填写的 OpenAI 兼容接口拉取模型列表。密钥只用于本次请求，不回传前端。 */
import { loadSettings } from './settings.js';

const MODEL_LIST_TIMEOUT_MS = 15000;

export function modelsUrlFromEndpoint(endpoint) {
  const raw = String(endpoint || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/images\/generations$/i, '')
    .replace(/\/models$/i, '');
  return stripped + '/models';
}

export function parseModelList(payload) {
  const rows = Array.isArray(payload) ? payload
    : Array.isArray(payload?.data) ? payload.data
    : Array.isArray(payload?.models) ? payload.models
    : [];
  const names = rows.map(readModelName).filter(Boolean);
  return [...new Set(names)].sort((left, right) => left.localeCompare(right));
}

function readModelName(row) {
  if (typeof row === 'string') return row.trim();
  return String(row?.id || row?.name || row?.model || '').trim();
}

export function resolveModelQuery(query = {}) {
  const settings = loadSettings();
  const saved = query.kind === 'image' ? settings.image : settings.text;
  return {
    endpoint: String(query.endpoint || saved.endpoint || '').trim(),
    key: String(query.key || saved.key || '').trim(),
  };
}

async function fetchModelPayload(url, key) {
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(MODEL_LIST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error('读取模型列表失败（' + response.status + '）');
  }
  return response.json();
}

export async function listRemoteModels(query = {}) {
  const { endpoint, key } = resolveModelQuery(query);
  if (!endpoint || !key) throw new Error('请先填写接口地址和密钥');
  const payload = await fetchModelPayload(modelsUrlFromEndpoint(endpoint), key);
  const models = parseModelList(payload);
  if (!models.length) throw new Error('接口没有返回可用模型');
  return models;
}
