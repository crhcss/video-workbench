/** 识字乐园对接：本机会话，保存草稿与成片，供送回拉取。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, DATA_DIR } from './settings.js';
import { literacyCoverage } from '../shared/coverage.js';
import { buildScenes } from '../shared/scenes.js';

const DIR = path.join(DATA_DIR, 'shizi-sessions');
fs.mkdirSync(DIR, { recursive: true });

function sessionPath(id) {
  const safe = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safe || safe.length < 8) throw new Error('无效的对接会话');
  return path.join(DIR, safe + '.json');
}

export function newSessionId() {
  return 'sz' + crypto.randomBytes(12).toString('hex');
}

export function loadSession(id) {
  const p = sessionPath(id);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function saveSession(session) {
  const p = sessionPath(session.id);
  session.updatedAt = new Date().toISOString();
  fs.writeFileSync(p, JSON.stringify(session, null, 2));
  return session;
}

/**
 * 创建或更新来自识字乐园的对接会话。
 */
export function upsertLinkSession(body) {
  const id = body.sessionId || newSessionId();
  const existing = loadSession(id);
  const session = existing || {
    id,
    createdAt: new Date().toISOString(),
    status: 'draft', // draft | rendered | sent
    project: null,
    jobId: null,
    relativePath: null,
    outFile: null,
    coverage: null,
  };
  session.from = 'shizi';
  session.char = String(body.char || session.char || '').trim();
  session.lessonId = Number(body.lessonId || session.lessonId || 0) || null;
  session.lessonTitle = String(body.lessonTitle || session.lessonTitle || '');
  session.sentence = body.sentence !== undefined ? String(body.sentence || '') : session.sentence || '';
  session.py = body.py !== undefined ? String(body.py || '') : session.py || '';
  session.meaning = body.meaning !== undefined ? String(body.meaning || '') : session.meaning || '';
  session.words = Array.isArray(body.words)
    ? body.words.map(String)
    : typeof body.words === 'string'
      ? body.words.split(/[,，、]/).map((s) => s.trim()).filter(Boolean)
      : session.words || [];
  session.returnUrl = String(body.returnUrl || session.returnUrl || '');
  if (body.project) session.project = body.project;
  return saveSession(session);
}

export function saveProjectSnapshot(id, project) {
  const session = loadSession(id);
  if (!session) throw new Error('对接会话不存在');
  session.project = project;
  if (session.status === 'sent') session.status = 'draft';
  return saveSession(session);
}

export function markRendered(id, { jobId, relativePath, outFile, project }) {
  const session = loadSession(id);
  if (!session) throw new Error('对接会话不存在');
  if (project) session.project = project;
  session.jobId = jobId;
  session.relativePath = relativePath;
  session.outFile = outFile;
  session.status = 'rendered';
  const proj = session.project || project;
  if (proj) {
    let scenes = Array.isArray(proj.scenes) ? proj.scenes : null;
    const looksLikeNamesOnly = scenes && scenes.length && typeof scenes[0] === 'string';
    const looksLikeNameObjs = scenes && scenes.length && scenes[0] && !scenes[0].texts && scenes[0].name;
    if (!scenes || looksLikeNamesOnly) {
      try { scenes = buildScenes(proj); } catch { scenes = []; }
    } else if (looksLikeNameObjs && scenes.every((s) => !s.texts)) {
      // job.scenes was [{name}] or just names mapped — rebuild
      try { scenes = buildScenes(proj); } catch { /* keep */ }
    }
    // If scenes are bare names from job progress
    if (scenes && scenes.length && typeof scenes[0] === 'string') {
      scenes = scenes.map((name) => ({ name }));
    }
    session.coverage = literacyCoverage({ ...proj, scenes });
  }
  return saveSession(session);
}

export function markSent(id) {
  const session = loadSession(id);
  if (!session) throw new Error('对接会话不存在');
  if (session.status !== 'rendered' && session.status !== 'sent') {
    throw new Error('还没有可送回的成片');
  }
  if (!session.outFile || !fs.existsSync(session.outFile)) {
    const fallback = session.relativePath ? path.join(ROOT, session.relativePath) : null;
    if (!fallback || !fs.existsSync(fallback)) throw new Error('成片文件不存在，无法送回');
    session.outFile = fallback;
  }
  session.status = 'sent';
  session.sentAt = new Date().toISOString();
  return saveSession(session);
}

export function publicSession(session) {
  if (!session) return null;
  return {
    id: session.id,
    status: session.status,
    char: session.char,
    lessonId: session.lessonId,
    lessonTitle: session.lessonTitle,
    sentence: session.sentence,
    py: session.py,
    meaning: session.meaning,
    words: session.words,
    returnUrl: session.returnUrl,
    jobId: session.jobId,
    relativePath: session.relativePath,
    coverage: session.coverage,
    hasVideo: Boolean(session.outFile && fs.existsSync(session.outFile)),
    project: session.project,
    updatedAt: session.updatedAt,
    createdAt: session.createdAt,
    sentAt: session.sentAt || null,
  };
}

export function resolveVideoPath(session) {
  if (!session) return null;
  if (session.outFile && fs.existsSync(session.outFile)) return session.outFile;
  if (session.relativePath) {
    const p = path.join(ROOT, session.relativePath);
    if (fs.existsSync(p)) return p;
  }
  return null;
}
