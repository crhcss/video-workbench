#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildScenes, resetSceneIds } from '../shared/scenes.js';

const ORIGIN = 'http://127.0.0.1:8787';

async function api(p, opts = {}) {
  const res = await fetch(ORIGIN + p, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(p + ' ' + res.status + ' ' + text.slice(0, 300));
  return json;
}

const char = '山';
const session = await api('/api/shizi/session', {
  method: 'POST',
  body: {
    char,
    lessonId: 2,
    lessonTitle: '身边的自然',
    sentence: '前面有一座高山。',
    py: 'shān',
    meaning: '山又高又大，站在地上。',
    words: ['大山', '山水', '登山'],
    returnUrl: 'http://127.0.0.1:43123/#/admin/shizi/factory/山',
  },
});
console.log('session', session.id, session.status);

const prepared = await api('/api/prepare', {
  method: 'POST',
  body: {
    tpl: 'literacy',
    input: char,
    seed: {
      pinyin: 'shān',
      meaning: '山又高又大，站在地上。',
      words: ['大山', '山水', '登山'],
      sentence: '前面有一座高山。',
    },
  },
});
const data = prepared.versions[0].data;
console.log('prepared keys', Object.keys(data), 'sentence=', data.sentence);

const project = {
  tpl: 'literacy',
  input: char,
  data,
  images: prepared.images,
  imageId: prepared.images[0]?.id || null,
  style: 'fresh',
  aspect: 'land',
  pace: 'normal',
  readOn: true,
  bgmOn: true,
  bgm: 0,
  versions: prepared.versions,
  ver: 0,
  advEdits: null,
};

await api('/api/shizi/session/' + session.id + '/project', { method: 'PUT', body: { project } });

const cov = await api('/api/shizi/coverage', { method: 'POST', body: { project } });
console.log('coverage', cov);

let job = await api('/api/render', { method: 'POST', body: { project } });
console.log('render started', job.id, job.status);
for (let i = 0; i < 180; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  job = await api('/api/render/' + job.id);
  if (i % 10 === 0) console.log('progress', job.progress, job.message);
  if (job.status === 'done' || job.status === 'error') break;
}
if (job.status !== 'done') {
  console.error('render failed', job);
  process.exit(1);
}
console.log('render done', job.relativePath, job.outFile);

const rendered = await api('/api/shizi/session/' + session.id + '/rendered', {
  method: 'POST',
  body: {
    jobId: job.id,
    relativePath: job.relativePath,
    outFile: job.outFile,
    project: (() => { resetSceneIds(1); return { ...project, scenes: buildScenes(project) }; })(),
  },
});
console.log('rendered session', rendered.status, rendered.coverage);

const sent = await api('/api/shizi/session/' + session.id + '/send', { method: 'POST', body: {} });
console.log('sent', sent.status, sent.hasVideo);

const videoRes = await fetch(ORIGIN + '/api/shizi/session/' + session.id + '/video');
if (!videoRes.ok) throw new Error('video fetch ' + videoRes.status);
const buf = Buffer.from(await videoRes.arrayBuffer());
const out = path.join('/workspace/video-workbench/output', 'e2e-shizi-' + char + '-' + session.id + '.mp4');
fs.writeFileSync(out, buf);
console.log('saved', out, 'bytes', buf.length);

const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,sample_rate,channels:format=duration', '-of', 'json', out], { encoding: 'utf8' });
console.log('ffprobe', probe.stdout);
console.log('SESSION_ID=' + session.id);
console.log('VIDEO_PATH=' + out);
console.log('E2E_OK');
