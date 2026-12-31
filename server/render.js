/** Local film render: TTS + HyperFrames + FFmpeg. No cloud video models. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BGMS } from '../shared/samples.js';
import { aspectSize, totalDur } from '../shared/scenes.js';
import { planFilm } from './plan.js';
import { writeComposition } from './composition.js';
import { synthesizeChinese, ensureTtsEnv } from './tts.js';
import { checkLocalTool } from './tool.js';
import { ROOT } from './settings.js';
import { resolveBgmFile } from './bgm-path.js';
import { resolveVenvPython } from './python-path.js';

const HF = path.join(ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');

const jobs = new Map();

export function getJob(id) {
  return jobs.get(id) || null;
}

function setJob(id, patch) {
  const cur = jobs.get(id) || { id };
  const next = { ...cur, ...patch, updatedAt: Date.now() };
  jobs.set(id, next);
  return next;
}

export async function startRender(project) {
  const tool = checkLocalTool();
  if (!tool.ok) {
    const id = 'job-' + Date.now();
    setJob(id, {
      id,
      status: 'error',
      progress: 0,
      message: tool.message,
      detail: tool.detail,
    });
    return getJob(id);
  }

  const id = 'job-' + Date.now();
  const workDir = path.join(ROOT, 'compositions', 'work-' + id);
  const outDir = path.join(ROOT, 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const safeName = String(project.input || 'video').replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 40);
  const outFile = path.join(outDir, safeName + '-' + id + '.mp4');

  setJob(id, {
    id,
    status: 'running',
    progress: 2,
    message: '正在准备画面和声音…',
    workDir,
    outFile,
  });

  // Fire and forget async pipeline
  (async () => {
    try {
      ensureTtsEnv();
      const plan = await planFilm(project, { withNarration: true });
      const scenes = plan.scenes;
      project.scenes = scenes;
      setJob(id, { progress: 8, message: '正在生成朗读…', scenes: scenes.map((s) => s.name) });

      const narrationFiles = [];
      if (project.readOn !== false) {
        if (plan.ttsError) {
          setJob(id, { status: 'error', progress: 0, message: '中文朗读未能生成', detail: '请检查本机语音组件', ttsFailed: true });
          return;
        }
        plan.narration.forEach((r, i) => { if (r.ok) narrationFiles[i] = r.path; });
      }
      setJob(id, { progress: 45, message: '正在生成朗读…' });

      const bgmMeta = BGMS[project.bgm ?? 0] || BGMS[0];
      const bgmFile = project.bgmOn !== false ? resolveBgmFile(bgmMeta.file) : null;

      setJob(id, { progress: 48, message: '正在编排画面…' });
      const comp = await writeComposition(project, workDir, { narrationFiles, bgmFile });

      setJob(id, { progress: 55, message: '正在合成本地成片…', width: comp.width, height: comp.height, duration: comp.duration });

      await runHyperframesRender(workDir, outFile, (pct, msg) => {
        setJob(id, { progress: Math.min(95, 55 + Math.round(pct * 0.4)), message: msg || '正在合成本地成片…' });
      });

      if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) {
        setJob(id, { status: 'error', message: '成片没有生成成功', detail: '请稍后重试，或点「重新检查」本地生成工具' });
        return;
      }

      const probe = probeFile(outFile);
      setJob(id, {
        status: 'done',
        progress: 100,
        message: '成片已保存',
        outFile,
        relativePath: path.relative(ROOT, outFile),
        probe,
        width: comp.width,
        height: comp.height,
        duration: comp.duration,
        aspectLabel: project.aspect === 'port' ? '竖屏 9:16 · 1080×1920' : '横屏 16:9 · 1920×1080',
        soundLabel: [project.readOn !== false ? '朗读' : null, project.bgmOn !== false ? '背景音乐' : null].filter(Boolean).join(' + ') || '无声',
      });
    } catch (e) {
      setJob(id, {
        status: 'error',
        progress: 0,
        message: '生成失败',
        detail: String(e.message || e).slice(0, 400),
      });
    }
  })();

  return getJob(id);
}

function runHyperframesRender(workDir, outFile, onProgress) {
  return new Promise((resolve, reject) => {
    const args = [HF, 'render', '-o', outFile, '--json'];
    const child = spawn(process.execPath, args, {
      cwd: workDir,
      env: {
        ...process.env,
        HYPERFRAMES_PYTHON: process.env.HYPERFRAMES_PYTHON || resolveVenvPython(),
        HYPERFRAMES_TELEMETRY: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d;
      const s = d.toString();
      const m = s.match(/(\d{1,3})%/);
      if (m) onProgress(Number(m[1]), '正在合成本地成片… ' + m[1] + '%');
    });
    child.stderr.on('data', (d) => {
      stderr += d;
      const s = d.toString();
      const m = s.match(/(\d{1,3})%/);
      if (m) onProgress(Number(m[1]), '正在合成本地成片… ' + m[1] + '%');
    });
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error((stderr || stdout || 'render failed').slice(0, 800)));
    });
  });
}

function probeFile(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,sample_rate,channels:format=duration,size', '-of', 'json', file],
    { encoding: 'utf8' }
  );
  try {
    const j = JSON.parse(r.stdout || '{}');
    const video = (j.streams || []).find((s) => s.codec_type === 'video');
    const audio = (j.streams || []).find((s) => s.codec_type === 'audio');
    return {
      duration: Number(j.format?.duration || 0),
      size: Number(j.format?.size || 0),
      video: video ? { codec: video.codec_name, width: video.width, height: video.height } : null,
      audio: audio ? { codec: audio.codec_name, sample_rate: audio.sample_rate, channels: audio.channels } : null,
    };
  } catch {
    return { raw: (r.stdout || r.stderr || '').slice(0, 500) };
  }
}
