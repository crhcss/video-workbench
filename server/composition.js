/** Write the HyperFrames project. Uses shared/stage.js — the same HTML the preview iframe shows. */
import fs from 'node:fs';
import path from 'node:path';
import { buildScenes, selectedImage, aspectSize, totalDur } from '../shared/scenes.js';
import { buildStageHtml } from '../shared/stage.js';

export function materializeBackground(img, workDir, urlPrefix = './assets/') {
  if (!img?.url) return '';
  fs.mkdirSync(path.join(workDir, 'assets'), { recursive: true });
  if (img.url.startsWith('data:image/svg+xml')) {
    const raw = img.url.replace(/^data:image\/svg\+xml;charset=utf-8,/, '').replace(/^data:image\/svg\+xml,/, '');
    fs.writeFileSync(path.join(workDir, 'assets', 'bg.svg'), decodeURIComponent(raw));
    return urlPrefix + 'bg.svg';
  }
  if (img.url.startsWith('data:')) {
    const m = img.url.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) return '';
    const ext = m[1].includes('png') ? 'png' : m[1].includes('webp') ? 'webp' : 'jpg';
    fs.writeFileSync(path.join(workDir, 'assets', 'bg.' + ext), Buffer.from(m[2], 'base64'));
    return urlPrefix + 'bg.' + ext;
  }
  if (img.localPath && fs.existsSync(img.localPath)) {
    const ext = path.extname(img.localPath) || '.png';
    fs.copyFileSync(img.localPath, path.join(workDir, 'assets', 'bg-upload' + ext));
    return urlPrefix + 'bg-upload' + ext;
  }
  if (img.url.startsWith('/uploads/')) {
    return img.url; // served by the local server (preview)
  }
  return img.url;
}

export async function writeComposition(project, workDir, { narrationFiles = [], bgmFile = null } = {}) {
  fs.mkdirSync(path.join(workDir, 'assets'), { recursive: true });
  const scenes = project.scenes?.length ? project.scenes : buildScenes(project);
  project = { ...project, scenes };
  const { width, height } = aspectSize(project.aspect || 'land');
  const img = selectedImage(project);
  const bgUrl = materializeBackground(img, workDir);
  const narr = narrationFiles.map((f, i) => {
    if (!f || !fs.existsSync(f)) return null;
    const name = 'narration-' + i + path.extname(f);
    fs.copyFileSync(f, path.join(workDir, 'assets', name));
    return './assets/' + name;
  });
  let bgm = null;
  if (bgmFile && fs.existsSync(bgmFile) && project.bgmOn !== false) {
    const name = 'bgm' + path.extname(bgmFile);
    fs.copyFileSync(bgmFile, path.join(workDir, 'assets', name));
    bgm = './assets/' + name;
  }
  const html = buildStageHtml(project, { bgUrl, narrationFiles: narr, bgmFile: bgm });
  fs.writeFileSync(path.join(workDir, 'index.html'), html);
  fs.writeFileSync(
    path.join(workDir, 'meta.json'),
    JSON.stringify({ width, height, duration: totalDur(scenes), scenes: scenes.map((s) => ({ name: s.name, dur: s.dur, narrationSec: s.narrationSec ?? null })), aspect: project.aspect, style: project.style }, null, 2)
  );
  return { workDir, width, height, duration: totalDur(scenes), scenes };
}
