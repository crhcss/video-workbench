/** Local Chinese narration (Matcha zh-baker + Vocos via sherpa-onnx). Offline. Cached so preview and render share the same audio and durations. */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './settings.js';

const PYTHON = process.env.VIDEO_WORKBENCH_PYTHON || path.join(ROOT, '.venv', 'bin', 'python');
const SCRIPT = path.join(ROOT, 'server', 'matcha_tts.py');
const CACHE = path.join(ROOT, 'data', 'tts-cache');
export const TTS_ENGINE = 'matcha-icefall-zh-baker|norm7-t3f0';

export function ensureTtsEnv() {}

export function ttsAvailable() {
  if (!fs.existsSync(PYTHON)) return false;
  if (!fs.existsSync(path.join(ROOT, 'models', 'matcha-icefall-zh-baker', 'model-steps-3.onnx'))) return false;
  if (!fs.existsSync(path.join(ROOT, 'models', 'vocos.onnx'))) return false;
  return spawnSync(PYTHON, ['-c', 'import sherpa_onnx, soundfile, numpy, parselmouth'], { encoding: 'utf8' }).status === 0;
}

function keyFor(text) {
  return crypto.createHash('sha1').update(TTS_ENGINE + '|' + String(text)).digest('hex').slice(0, 20);
}

export function wavDuration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const d = Number((r.stdout || '').trim());
  return Number.isFinite(d) ? d : 0;
}

/** Synthesize many texts (cached). Returns [{ ok, path, seconds, text }] */
export function synthesizeMany(texts) {
  fs.mkdirSync(CACHE, { recursive: true });
  const results = texts.map((text) => {
    const p = path.join(CACHE, keyFor(text) + '.wav');
    return { text, path: p, cached: fs.existsSync(p) && fs.statSync(p).size > 1000 };
  });
  const metaFor = (p) => p.replace(/\.wav$/, '.json');
  // 旧缓存没有记录被跳过的字词，重新合成一次以确认
  const todo = results.filter((r) => String(r.text || '').trim() && (!r.cached || !fs.existsSync(metaFor(r.path))));
  const fresh = new Map();
  if (todo.length) {
    const args = [SCRIPT];
    const txts = [];
    todo.forEach((r) => {
      const tf = path.join(CACHE, keyFor(r.text) + '.txt');
      fs.writeFileSync(tf, String(r.text));
      txts.push(tf);
      args.push(tf, r.path);
    });
    const run = spawnSync(PYTHON, args, { encoding: 'utf8', timeout: 300000 });
    txts.forEach((f) => fs.rmSync(f, { force: true }));
    if (run.status !== 0) {
      const err = (run.stderr || run.stdout || '朗读生成失败').slice(-500);
      return Promise.resolve(results.map((r) => ({ ...r, ok: false, error: err })));
    }
    let parsed = [];
    try { parsed = JSON.parse((run.stdout || '').trim().split('\n').pop()); } catch { parsed = []; }
    todo.forEach((r, i) => {
      const info = parsed[i] || {};
      const meta = { normalized: info.normalized ?? null, skipped: info.skipped || [], error: info.error || null };
      fresh.set(r.path, meta);
      if (fs.existsSync(r.path)) fs.writeFileSync(metaFor(r.path), JSON.stringify(meta));
    });
  }
  return Promise.resolve(
    results.map((r) => {
      let meta = fresh.get(r.path);
      if (!meta) {
        try { meta = JSON.parse(fs.readFileSync(metaFor(r.path), 'utf8')); } catch { meta = { skipped: [] }; }
      }
      const hasAudio = fs.existsSync(r.path) && fs.statSync(r.path).size > 1000;
      // 只有读音内容（字母、声调字母、汉字等）被跳过才算朗读缺失；括号之类的标点被跳过不影响
      const skipped = (meta.skipped || []).filter((w) => /[\p{L}\p{N}]/u.test(w));
      let error;
      if (!hasAudio) error = meta.error || '朗读生成失败';
      else if (skipped.length) error = '朗读时有字词没有读出来：' + skipped.join('、');
      else if (meta.error) error = meta.error;
      const ok = !error;
      return { ...r, ok, skipped, normalized: meta.normalized ?? undefined, seconds: hasAudio ? wavDuration(r.path) : 0, error };
    })
  );
}

export async function synthesizeChinese(text, outPath) {
  const [r] = await synthesizeMany([text]);
  if (!r.ok) return { ok: false, error: r.error };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.copyFileSync(r.path, outPath);
  return { ok: true, path: outPath, seconds: r.seconds };
}

export async function probeChineseTts(workDir) {
  const sample = path.join(workDir, 'tts-probe.wav');
  const r = await synthesizeChinese('床前明月光。', sample);
  if (!r.ok) return { ok: false, error: r.error };
  const vd = spawnSync('ffmpeg', ['-i', sample, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8', timeout: 20000 });
  const mean = (vd.stderr || '').match(/mean_volume:\s*([-0-9.]+)\s*dB/);
  const meanDb = mean ? Number(mean[1]) : null;
  const silent = meanDb !== null && meanDb < -50;
  return { ok: !silent, path: sample, seconds: r.seconds, meanVolumeDb: meanDb, engine: TTS_ENGINE };
}
